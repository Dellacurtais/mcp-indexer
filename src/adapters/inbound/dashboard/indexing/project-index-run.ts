import type { ProgressEvent } from './interfaces/progress-event.js';
import { EVENT_STREAM_HEADERS, INDEX_EVENT_LIMIT, INDEX_HEARTBEAT_MS } from './constants/stream.js';
import type { IndexListener } from './interfaces/index-process.js';

export class ProjectIndexRun {
  private readonly history: ProgressEvent[] = [];
  private readonly subscribers = new Set<IndexListener>();
  completed = false;

  constructor(readonly projectId: number) {}

  publish(event: ProgressEvent): void {
    if (this.completed) return;
    this.completed = event.type === 'done';
    this.history.push(event);
    if (this.history.length > INDEX_EVENT_LIMIT) this.history.shift();
    for (const send of this.subscribers) send(event);
  }

  stream(signal: AbortSignal): Response {
    let detach: () => void;
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const encoder = new TextEncoder();
        const close = () => {
          detach();
          controller.close();
        };
        const send: IndexListener = (event) => {
          controller.enqueue(encoder.encode('data: ' + JSON.stringify(event) + '\n\n'));
          if (event.type === 'done') close();
        };
        const heartbeat = setInterval(
          () => controller.enqueue(encoder.encode(': ping\n\n')),
          INDEX_HEARTBEAT_MS,
        );
        detach = () => {
          clearInterval(heartbeat);
          this.subscribers.delete(send);
          signal.removeEventListener('abort', close);
        };
        if (signal.aborted) {
          close();
          return;
        }
        this.subscribers.add(send);
        signal.addEventListener('abort', close, { once: true });
        for (const event of this.history) send(event);
      },
      cancel: () => detach(),
    });
    return new Response(body, { headers: EVENT_STREAM_HEADERS });
  }
}
