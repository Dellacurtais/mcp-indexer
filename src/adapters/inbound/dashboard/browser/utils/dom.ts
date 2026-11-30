export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error('Elemento do painel ausente: ' + id);
  return element as T;
}

export function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

export function valueOf(id: string): string {
  return byId<HTMLInputElement | HTMLSelectElement>(id).value.trim();
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function feedback(element: HTMLElement, text: string, tone?: 'error' | 'success'): void {
  element.textContent = text;
  element.classList.toggle('error', tone === 'error');
  element.classList.toggle('success', tone === 'success');
}

export function bindAction(
  button: HTMLButtonElement,
  action: () => Promise<void>,
  onError: (error: unknown) => void,
): void {
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      onError(error);
    } finally {
      button.disabled = false;
    }
  });
}
