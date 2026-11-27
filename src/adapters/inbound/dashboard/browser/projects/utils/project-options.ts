import type { ProjectSummary } from '../../../routes/interfaces/projects.js';

export function fillProjectOptions(
  select: HTMLSelectElement,
  projects: ProjectSummary[],
  key: 'id' | 'root_path',
): void {
  const previous = select.value;
  const options = projects.map((project) => new Option(project.name, String(project[key])));
  select.replaceChildren(...(options.length ? options : [new Option('Nenhum projeto cadastrado', '')]));
  if (options.some((option) => option.value === previous)) select.value = previous;
}
