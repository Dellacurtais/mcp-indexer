export interface StructureIndex {
  refresh(project: number, root: string): Promise<number>;
}
