import type { ProfileStatus } from '../../../routes/interfaces/profile.js';

export interface ProfileEditorTarget {
  status: ProfileStatus;
  save(values: Record<string, unknown>): Promise<unknown>;
}
