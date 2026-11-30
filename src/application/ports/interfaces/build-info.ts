export interface BuildInfo {
  built: string;
  branch?: string;
  revision?: string;
  dirty?: boolean;
}
export interface PackageVersion {
  version: string;
  stamp?: BuildInfo;
  entry: string;
}
