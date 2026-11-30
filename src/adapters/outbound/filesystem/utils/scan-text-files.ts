import { glob as fastGlob } from 'glob';
import { DISK_FALLBACK_IGNORE, DISK_FALLBACK_MAX_FILES } from '../constants/grep.js';
export async function scanDiskForGrep(rootPath: string, glob: string | undefined): Promise<string[]> {
  const pattern = glob && glob.length > 0 ? glob : '**/*';
  try {
    const matches = await fastGlob(pattern, {
      cwd: rootPath,
      nodir: true,
      dot: false,
      absolute: false,
      ignore: DISK_FALLBACK_IGNORE,
    });
    // Normalize to forward slashes (Windows) and cap.
    return matches.slice(0, DISK_FALLBACK_MAX_FILES).map((p) => p.split('\\').join('/'));
  } catch {
    return [];
  }
}
