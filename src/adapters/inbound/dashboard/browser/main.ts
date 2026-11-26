import { ConfigurationPanel } from './configuration/configuration-panel.js';
import { DocumentationPanel } from './documentation/documentation-panel.js';
import { ExplorerPanel } from './explorer/explorer-panel.js';
import { DashboardClient } from './http/dashboard-client.js';
import { DashboardRouter } from './navigation/dashboard-router.js';
import { ProjectsApi } from './projects/projects-api.js';
import { ProjectsPanel } from './projects/projects-panel.js';
import { SearchPanel } from './search/search-panel.js';

const http = new DashboardClient();
const projects = new ProjectsApi(http);

new DashboardRouter({
  projects: new ProjectsPanel(projects),
  docs: new DocumentationPanel(http),
  config: new ConfigurationPanel(http),
  search: new SearchPanel(http, projects),
  explore: new ExplorerPanel(http, projects),
}).start();
