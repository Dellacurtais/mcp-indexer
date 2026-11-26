import { DASHBOARD_TABS, DEFAULT_TAB } from './constants/tabs.js';
import type { DashboardPanel, DashboardTab } from '../interfaces/dashboard-panel.js';

export class DashboardRouter {
  constructor(private readonly panels: Record<DashboardTab, DashboardPanel>) {}

  start(): void {
    window.addEventListener('hashchange', () => this.open());
    this.open();
  }

  private open(): void {
    const hash = location.hash.slice(1);
    const tab = DASHBOARD_TABS.find((name) => name === hash) ?? DEFAULT_TAB;
    for (const link of document.querySelectorAll<HTMLElement>('nav .tab')) {
      const active = link.dataset.tab === tab;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    for (const section of document.querySelectorAll('.view')) {
      section.classList.toggle('hidden', section.id !== 'view-' + tab);
    }
    const panel = this.panels[tab];
    void Promise.resolve(panel.activate()).catch((error) => panel.showError(error));
  }
}
