/** Injectable clock so the pure-ish lib never calls Date.now() directly. */
export type NowFn = () => number;
