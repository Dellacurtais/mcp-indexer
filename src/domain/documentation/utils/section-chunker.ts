export function blocks(text: string): string[] {
  const result: string[] = [];
  let current: string[] = [],
    fence = '';
  const flush = () => {
    if (current.length) result.push(current.join('\n'));
    current = [];
  };
  for (const line of text.split('\n')) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (!fence && mark) {
      flush();
      fence = mark;
      current.push(line);
      continue;
    }
    if (fence) {
      current.push(line);
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) {
        fence = '';
        flush();
      }
      continue;
    }
    if (!line.trim()) flush();
    else current.push(line);
  }
  flush();
  return result;
}
