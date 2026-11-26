import type { ChatProvider } from '../ports/interfaces/chat-provider.js';
import type {
  ExplorationActions,
  ExplorationJournal,
  ExplorationSnapshot,
  ExplorerProvider,
  ExplorerOptions,
  ExplorerTool,
} from '../ports/interfaces/exploration.js';
import type { ExploreJob } from './interfaces/explore-job.js';
import { JOB_TTL_MS, MAX_JOBS } from './constants/jobs.js';
import { runExplorer } from './run-explorer.js';

export class ExploreProject implements ExplorationActions {
  private readonly jobs = new Map<string, ExploreJob>();
  private readonly stop = new AbortController();
  private sequence = 0;
  constructor(
    private readonly provider: () => ExplorerProvider,
    private readonly tools: () => ReadonlyMap<string, ExplorerTool>,
    private readonly journal: ExplorationJournal,
    private readonly pollMs: number,
    private readonly log: (line: string) => void,
    private readonly options: ExplorerOptions = {},
  ) {}

  async start(projectId: number, name: string, task: string, scope?: string): Promise<ExplorationSnapshot> {
    if (this.stop.signal.aborted) throw Error('Explorer is closing');
    let selected: ExplorerProvider;
    try {
      selected = this.provider();
    } catch (error) {
      return { status: 'provider-error', message: error instanceof Error ? error.message : String(error) };
    }
    if ('unavailable' in selected) return { status: selected.unavailable };
    this.reap();
    const provider = selected.provider;
    const id = 'exp_' + ++this.sequence;
    const job: ExploreJob = {
      id,
      task,
      model: provider.name + ':' + provider.model,
      status: 'running',
      startedAt: Date.now(),
      toolCalls: 0,
      spentUsd: 0,
      done: Promise.resolve(),
    };
    this.jobs.set(id, job);
    job.done = this.run(
      job,
      projectId,
      name,
      scope?.trim() ? task + '\n\nScope hint: ' + scope.trim() : task,
      provider,
    );
    return this.poll(id);
  }
  private async run(
    job: ExploreJob,
    projectId: number,
    projectName: string,
    task: string,
    provider: ChatProvider,
  ) {
    try {
      const result = await runExplorer({ provider, tools: this.tools(), projectName }, task, {
        ...this.options,
        signal: this.stop.signal,
        onProgress: (e) => {
          if (e.type === 'tool') {
            job.toolCalls = e.calls;
            job.lastTool = e.detail;
          }
          this.log(`agent_explore[${e.calls}] ${e.type}:${e.detail}`);
        },
      });
      job.status = result.stopReason === 'error' ? 'error' : 'done';
      Object.assign(job, {
        report: result.report,
        error: result.stopReason === 'error' ? result.report : undefined,
        toolCalls: result.toolCalls,
        spentUsd: result.spentUsd,
        stopReason: result.stopReason,
      });
      this.record(
        {
          projectId,
          task,
          model: job.model,
          status: job.status,
          stopReason: result.stopReason,
          durationMs: result.durationMs,
          toolCalls: result.toolCalls,
          ...result.usage,
          costUsd: result.spentUsd,
          trail: result.trail,
          report: result.report,
        },
        provider,
      );
    } catch (error) {
      job.status = 'error';
      job.error = error instanceof Error ? error.message : String(error);
      this.record(
        {
          projectId,
          task,
          model: job.model,
          status: 'error',
          stopReason: 'error',
          durationMs: Date.now() - job.startedAt,
          toolCalls: job.toolCalls,
          inputTokens: 0,
          outputTokens: 0,
          cachedInputTokens: 0,
          costUsd: job.spentUsd,
          trail: [],
          report: 'explore failed: ' + job.error,
        },
        provider,
      );
    } finally {
      job.finishedAt = Date.now();
    }
  }
  private record(run: Parameters<ExplorationJournal['record']>[0], provider: ChatProvider) {
    try {
      this.journal.record(run, provider);
    } catch (e) {
      this.log('explore: failed to persist run — ' + String(e));
    }
  }
  async poll(id: string): Promise<ExplorationSnapshot> {
    this.reap();
    const job = this.jobs.get(id);
    if (!job) return { status: 'missing' };
    if (job.status === 'running') {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          job.done,
          new Promise<void>((r) => {
            timer = setTimeout(r, this.pollMs);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
    if (job.status === 'running')
      return {
        status: 'running',
        id,
        seconds: Math.round((Date.now() - job.startedAt) / 1000),
        toolCalls: job.toolCalls,
        lastTool: job.lastTool,
      };
    if (!this.jobs.delete(id)) return { status: 'missing' };
    if (job.status === 'error')
      return { status: 'error', id: job.id, message: job.error ?? job.report ?? '' };
    return {
      status: 'done',
      model: job.model,
      report: job.report ?? '',
      toolCalls: job.toolCalls,
      spentUsd: job.spentUsd,
      stopReason: job.stopReason,
    };
  }
  private reap() {
    const cutoff = Date.now() - JOB_TTL_MS;
    const finished = [...this.jobs.values()]
      .filter((j) => j.finishedAt !== undefined)
      .sort((a, b) => a.finishedAt! - b.finishedAt!);
    for (const job of finished)
      if (job.finishedAt! < cutoff || this.jobs.size > MAX_JOBS) this.jobs.delete(job.id);
  }
  async close() {
    this.stop.abort();
    await Promise.all([...this.jobs.values()].map((job) => job.done));
    this.jobs.clear();
  }
}
