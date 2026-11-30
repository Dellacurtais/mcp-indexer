import type { OpenedProject } from '../interfaces/workspace.js';
import { LocalCodeSource } from '../../adapters/outbound/filesystem/local-code-source.js';
import { DiscoverCode } from '../../application/code/discover-code.js';
import { GrepCode } from '../../application/code/grep-code.js';
import { CollectContext } from '../../application/code/collect-context.js';
import { DescribeProject } from '../../application/code/navigation/describe-project.js';
import { FileDependencies } from '../../application/code/navigation/file-dependencies.js';
import { ListCodeDirectory } from '../../application/code/navigation/list-code-directory.js';
import { ReadCodeFile } from '../../application/code/navigation/read-code-file.js';
import { InspectFileStructure } from '../../application/code/navigation/inspect-file-structure.js';
import { NavigateSymbols } from '../../application/code/navigation/navigate-symbols.js';
import { ReadSymbols } from '../../application/code/navigation/read-symbols.js';
import { FindReferences } from '../../application/code/navigation/find-references.js';
import { PrepareSymbolEdit } from '../../application/code/navigation/prepare-symbol-edit.js';
export function codeServices(opened: OpenedProject) {
  const { db, runtime } = opened;
  const engine = runtime.search;
  const files = new LocalCodeSource();
  return {
    projects: new DescribeProject(db),
    dependencies: new FileDependencies(db),
    directory: new ListCodeDirectory(db, files),
    files: new ReadCodeFile(db, files, process.env.CODER_READ_FILE_AUTOFULL_DISABLE !== '1'),
    structure: new InspectFileStructure(db, files),
    symbols: new NavigateSymbols(db),
    symbolContent: new ReadSymbols(db, files, engine),
    references: new FindReferences(db, files),
    edits: new PrepareSymbolEdit(db, files),
    search: new DiscoverCode(db, engine),
    context: new CollectContext(engine, runtime.rag.query, db),
    grep: new GrepCode(
      db,
      { grep: files.grepInFiles, scan: files.scanDiskForGrep },
      process.env.MCP_FTS_CONTENT_GREP !== '0',
    ),
    documents: runtime.rag.query,
  };
}
