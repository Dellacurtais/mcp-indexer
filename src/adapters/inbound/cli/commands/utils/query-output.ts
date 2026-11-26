export const writeLine = (s: string): void => {
  process.stdout.write(s.endsWith('\n') ? s : s + '\n');
};

export const coveragePercent = (e: number, t: number): number => (t > 0 ? Math.round((e / t) * 100) : 0);
