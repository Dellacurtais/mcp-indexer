export function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function val(id: string): string {
  return el<HTMLInputElement>(id).value.trim();
}

export async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    '/api/docs' + path,
    body === undefined
      ? {}
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.error ?? response.statusText);
  return result as T;
}
