import type { DASHBOARD_TABS } from '../navigation/constants/tabs.js';

export type DashboardTab = (typeof DASHBOARD_TABS)[number];

export interface DashboardPanel {
  activate(): void | Promise<void>;
  showError(error: unknown): void;
}
