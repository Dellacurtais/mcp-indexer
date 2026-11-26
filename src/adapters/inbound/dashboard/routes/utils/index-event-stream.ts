import type { IndexEvents } from '../../../../../application/ports/interfaces/project-indexing.js';
import { EVENT_STREAM_HEADERS, INDEX_HEARTBEAT_MS } from '../constants/stream.js';

export function indexEventStream(events: IndexEvents, signal: AbortSignal): Response {
  let detach: (() => void) | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      if (signal.aborted) {
        controller.close();
        return;
      }
      const encoder = new TextEncoder();
      const heartbeat = setInterval(
        () => controller.enqueue(encoder.encode(': ping\n\n')),
        INDEX_HEARTBEAT_MS,
      );
      let unsubscribe: (() => void) | undefined;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        detach?.();
        controller.close();
      };
      detach = () => {
        clearInterval(heartbeat);
        signal.removeEventListener('abort', finish);
        unsubscribe?.();
      };
      signal.addEventListener('abort', finish, { once: true });
      unsubscribe = events.subscribe((event) => {
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(event) + '\n\n'));
        if (event.type === 'done') finish();
      });
      // A completed run can replay its final event during subscription.
      if (finished) unsubscribe();
    },
    cancel() {
      detach?.();
    },
  });
  return new Response(body, { headers: EVENT_STREAM_HEADERS });
}
