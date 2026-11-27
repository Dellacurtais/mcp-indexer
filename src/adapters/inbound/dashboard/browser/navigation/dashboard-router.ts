import { DASHBOARD_TABS, DEFAULT_TAB } from './constants/tabs.js';
import type { DashboardPanel, DashboardTab } from '../interfaces/dashboard-panel.js';
import { byId } from '../utils/dom.js';

export class DashboardRouter {
  constructor(private readonly panels: Record<DashboardTab, DashboardPanel>) {}

  start(): void {
    byId('server-address').textContent = location.host;
    window.addEventListener('hashchange', () => this.open());
    byId('quick-search').addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      this.focusSearch();
    });
    document.addEventListener('keydown', (event) => {
      if (
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (event.target instanceof Element &&
          event.target.closest('input,select,textarea,[contenteditable=true]'))
      )
        return;
      event.preventDefault();
      this.focusSearch();
    });
    document.querySelector('.skip')?.addEventListener('click', (event) => {
      event.preventDefault();
      byId('app').focus();
    });
    this.open();
  }

  private focusSearch(): void {
    if (location.hash === '#search') byId('search-query').focus();
    else {
      window.addEventListener('hashchange', () => byId('search-query').focus(), { once: true });
      location.hash = 'search';
    }
  }

  private open(): void {
    const tab = DASHBOARD_TABS.find((name) => name === location.hash.slice(1)) ?? DEFAULT_TAB;
    for (const link of document.querySelectorAll<HTMLElement>('nav .tab')) {
      const active = link.dataset.tab === tab;
      link.classList.toggle('active', active);
      if (active) {
        link.setAttribute('aria-current', 'page');
        const label = link.textContent?.trim() ?? '';
        byId('current-tab').textContent = label;
        document.title = label + ' · code-context';
      } else link.removeAttribute('aria-current');
    }
    for (const section of document.querySelectorAll('.view'))
      section.classList.toggle('hidden', section.id !== 'view-' + tab);
    const panel = this.panels[tab];
    void Promise.resolve(panel.activate()).catch((error) => panel.showError(error));
  }
}
