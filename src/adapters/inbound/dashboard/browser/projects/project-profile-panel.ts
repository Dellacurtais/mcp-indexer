import type { ProjectIdentity } from '../../routes/interfaces/projects.js';
import { ProfileEditor } from '../retrieval/profile-editor.js';
import { byId, errorMessage, feedback } from '../utils/dom.js';
import type { ProjectsApi } from './projects-api.js';

export class ProjectProfilePanel {
  private readonly section = byId('project-profile-panel');
  private readonly status = byId('project-profile-status');
  private readonly editor = new ProfileEditor(byId('project-profile-fields'));
  private revision = 0;

  constructor(private readonly projects: ProjectsApi) {
    byId('close-project-profile').addEventListener('click', () => this.close());
  }

  async show(project: ProjectIdentity): Promise<void> {
    const revision = ++this.revision;
    this.editor.clear();
    byId('project-profile-title').textContent = 'Perfil de busca · ' + project.name;
    this.section.classList.remove('hidden');
    this.section.scrollIntoView({ block: 'nearest' });
    feedback(this.status, 'Carregando…');
    try {
      const status = await this.projects.profile(project.id);
      if (revision !== this.revision) return;
      feedback(this.status, '');
      this.editor.show({ status, save: (values) => this.projects.configureProfile(project.id, values) });
    } catch (error) {
      if (revision === this.revision) feedback(this.status, errorMessage(error), 'error');
    }
  }

  close(): void {
    this.revision++;
    this.editor.clear();
    this.section.classList.add('hidden');
  }
}
