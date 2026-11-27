export function bindForm(
  form: HTMLFormElement,
  submit: HTMLButtonElement,
  action: () => Promise<void>,
  onError: (error: unknown) => void,
): void {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    try {
      await action();
    } catch (error) {
      onError(error);
    } finally {
      submit.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
}
