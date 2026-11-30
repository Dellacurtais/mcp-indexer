// Handle -v / --version (and legacy -V) before commander parses subcommands.
export const versionFlags = new Set(['-v', '-V', '--version']);
