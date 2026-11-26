export interface RobotsPolicy {
  isAllowed(url: string, agent: string): boolean | undefined;
}
export type RobotsParser = (url: string, body: string) => RobotsPolicy;
