export function words(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_/.-]+/g, ' ');
}

export function windows(body: string): string[] {
  if (body.length <= 1200) return [body];
  const count = Math.min(4, Math.ceil(body.length / 1050));
  return Array.from({ length: count }, (_, i) => {
    const start = Math.round((i * (body.length - 1200)) / (count - 1));
    return body.slice(start, start + 1200);
  });
}
