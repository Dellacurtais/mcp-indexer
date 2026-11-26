import { docTools } from '../../document-tools.js';
import type { McpTool } from '../../tool.js';
import { execTools } from '../exec.js';
import { exploreTools } from '../explore.js';
import { fileTools } from '../file.js';
import { packTools } from '../pack.js';
import { projectTools } from '../projects.js';
import { maintenanceTools } from '../reindex.js';
import { searchTools } from '../search.js';
import { symbolTools } from '../symbols.js';

/** The session advertises this registry through its configured tool allowlist. */
export const allTools: McpTool[] = [
  ...projectTools,
  ...searchTools,
  ...docTools,
  ...fileTools,
  ...symbolTools,
  ...packTools,
  ...maintenanceTools,
  ...exploreTools,
  ...execTools,
];
