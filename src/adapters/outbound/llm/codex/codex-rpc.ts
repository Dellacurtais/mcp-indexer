import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { CODEX_RPC_TIMEOUT_MS } from './constants/codex.js';
import type { PendingRpcRequest, RpcMessage, RpcWait } from './interfaces/rpc.js';

export class CodexRpc {
  private readonly requests = new Map<number, PendingRpcRequest>();
  private readonly listeners = new Set<(message: RpcMessage) => void>();
  private readonly ended = new Set<(error: Error) => void>();
  private readonly exited: Promise<void>;
  private closed?: Error;
  private nextId = 1;

  constructor(private readonly child: ChildProcessWithoutNullStreams) {
    this.exited = new Promise((resolve) => child.once('close', () => resolve()));
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => this.receive(line));
    child.stderr.resume();
    child.on('error', (error: NodeJS.ErrnoException) => {
      this.stop(
        Error(
          error.code === 'ENOENT'
            ? 'Instale o Codex CLI ou indique CODE_CONTEXT_CODEX_BINARY.'
            : 'O mcp-indexer não conseguiu iniciar o Codex CLI.',
        ),
      );
    });
    child.stdin.on('error', () => this.stop(Error('A conexão com o Codex CLI foi encerrada.')));
    child.on('exit', () => this.stop(Error('O Codex CLI encerrou a conexão.')));
  }

  request<T>(method: string, params?: Record<string, unknown>): Promise<T> {
    if (this.closed) return Promise.reject(this.closed);
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.requests.delete(id);
        reject(Error('O Codex CLI excedeu o tempo de resposta em ' + method + '.'));
      }, CODEX_RPC_TIMEOUT_MS);
      this.requests.set(id, { resolve: (value) => resolve(value as T), reject, timeout });
      this.send({ id, method, params });
    });
  }

  notify(method: string): void {
    this.send({ method });
  }

  on(listener: (message: RpcMessage) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  waitFor<T>(method: string, accepts: (event: T) => boolean, ms: number): RpcWait<T> {
    if (this.closed) return { result: Promise.reject(this.closed), cancel: () => {} };
    let cancel = () => {};
    const result = new Promise<T>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        this.ended.delete(onEnd);
        unsubscribe();
      };
      const onEnd = (error: Error) => {
        cleanup();
        reject(error);
      };
      const timer = setTimeout(() => onEnd(Error('O Codex CLI excedeu o tempo de resposta.')), ms);
      const unsubscribe = this.on((message) => {
        if (message.method !== method) return;
        const event = message.params as T;
        if (!event || !accepts(event)) return;
        cleanup();
        resolve(event);
      });
      this.ended.add(onEnd);
      cancel = () => onEnd(Error('Operação cancelada.'));
    });
    return { result, cancel };
  }

  async close(): Promise<void> {
    this.stop(Error('Conexão local encerrada.'));
    if (!this.child.killed) {
      this.child.stdin.end();
      this.child.kill();
    }
    await this.exited;
  }

  private send(message: RpcMessage): void {
    if (!this.closed) this.child.stdin.write(JSON.stringify(message) + '\n');
  }

  private receive(line: string): void {
    let message: RpcMessage;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (!message || typeof message !== 'object') return;
    if (message.method && message.id !== undefined) {
      this.send({ id: message.id, error: { code: -32601, message: 'Client operation unavailable' } });
      return;
    }
    if (message.method) {
      for (const listener of this.listeners) listener(message);
      return;
    }
    if (typeof message.id !== 'number') return;
    const pending = this.requests.get(message.id);
    if (!pending) return;
    clearTimeout(pending.timeout);
    this.requests.delete(message.id);
    if (message.error)
      pending.reject(
        Error('O Codex CLI recusou a operação (código ' + (message.error.code ?? 'desconhecido') + ').'),
      );
    else pending.resolve(message.result);
  }

  private stop(error: Error): void {
    if (this.closed) return;
    this.closed = error;
    for (const { reject, timeout } of this.requests.values()) {
      clearTimeout(timeout);
      reject(error);
    }
    this.requests.clear();
    for (const ended of this.ended) ended(error);
    this.ended.clear();
    this.listeners.clear();
  }
}
