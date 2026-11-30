import type { ProgressEvent as IndexEvent } from '../../routes/interfaces/indexing.js';
import { INDEX_PHASES } from './constants/projects.js';
import { byId, errorMessage } from '../utils/dom.js';
import type { IndexProgressView } from './interfaces/index-progress.js';
import type { ProjectsApi } from './projects-api.js';

export class ProjectIndexMonitor {
  private readonly runs = new Map<number, IndexProgressView>();
  private visible?: IndexProgressView;
  private readonly bar = byId<HTMLProgressElement>('index-progress');
  private readonly log = byId('index-log');

  constructor(
    private readonly projects: ProjectsApi,
    private readonly onComplete: () => void,
  ) {
    window.addEventListener('pagehide', (event) => {
      if (!event.persisted) {
        for (const run of this.runs.values()) run.stream?.close();
        this.runs.clear();
      }
    });
  }

  async open(id: number): Promise<void> {
    const current = this.runs.get(id);
    if (current) {
      this.display(current);
      return;
    }

    const run: IndexProgressView = { phase: 'structural', counter: 'iniciando…', current: 0, lines: [] };
    this.runs.set(id, run);
    this.display(run);
    try {
      const { runId } = await this.projects.startIndex(id);
      if (!this.runs.has(id)) return;
      const stream = this.projects.progress(id, runId);
      run.stream = stream;
      stream.onmessage = (message) => {
        let event: IndexEvent;
        try {
          event = JSON.parse(message.data);
        } catch {
          return;
        }
        if (event?.type === 'log') {
          run.lines.push(event.line);
          if (run === this.visible) {
            this.log.classList.remove('hidden');
            this.log.append(event.line + '\n');
            this.log.scrollTop = this.log.scrollHeight;
          }
        } else if (event?.type === 'progress') {
          run.phase = event.phase;
          if (event.total && event.current != null) {
            run.total = event.total;
            run.current = event.current;
            run.counter =
              event.current.toLocaleString('pt-BR') + ' de ' + event.total.toLocaleString('pt-BR');
          }
          if (run === this.visible) this.updateCounter(run);
        } else if (event?.type === 'done') {
          this.finish(id, run, event.ok ? 'done' : 'failed', (event.ok ? '✔ ' : '✗ ') + event.message);
          if (event.ok) this.onComplete();
        }
      };
      stream.onerror = () => this.finish(id, run, 'failed', 'conexão interrompida');
    } catch (error) {
      this.finish(id, run, 'failed', 'Erro: ' + errorMessage(error));
    }
  }

  private finish(id: number, run: IndexProgressView, phase: string, counter: string): void {
    run.stream?.close();
    this.runs.delete(id);
    run.phase = phase;
    run.counter = counter;
    if (run === this.visible) this.updateCounter(run);
  }

  private display(run: IndexProgressView): void {
    this.visible = run;
    byId('index-panel').classList.remove('hidden');
    this.log.textContent = run.lines.length ? run.lines.join('\n') + '\n' : '';
    this.log.classList.toggle('hidden', !run.lines.length);
    this.updateCounter(run);
  }

  private updateCounter(run: IndexProgressView): void {
    byId('index-phase').textContent = INDEX_PHASES[run.phase] ?? run.phase;
    byId('index-counter').textContent = run.counter;
    this.bar.max = run.total ?? 1;
    this.bar.value = run.current;
  }
}
