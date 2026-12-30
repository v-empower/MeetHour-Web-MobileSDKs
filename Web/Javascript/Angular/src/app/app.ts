import { AfterViewInit, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet, Routes } from '@angular/router';

import { Backend } from './backend.service';
import { PAGES } from './pages';
import { pageIcon } from './ui';

export const routes: Routes = [
  ...PAGES.map(p => ({ path: p.path, component: p.component, data: { nav: p.nav, title: p.title } })),
  { path: '**', redirectTo: 'home' }
];

// [label, route, kit icon]
const NAV: [string, [string, string, string][]][] = [
  ['Start', [['Home', 'home', 'home'], ['Settings', 'settings', 'settings']]],
  ['Meetings', [['Meetings', 'meetings', 'meetings'], ['Schedule', 'schedule', 'schedule'], ['Join', 'join', 'join']]],
  ['People', [['Contacts', 'contacts', 'contacts'], ['Hosts', 'hosts', 'hosts']]],
  ['Content', [['Recordings', 'recordings', 'recordings'], ['Transcriptions', 'transcriptions', 'transcriptions']]],
  ['Insights', [['Analytics', 'analytics', 'analytics']]],
  ['Webinars', [['Webinars', 'webinars', 'webinars']]],
  ['Account', [['Subscription', 'subscription', 'subscription'], ['Notifications', 'notifications', 'notifications']]],
  ['Developer', [['Webhooks', 'webhooks', 'webhooks'], ['API Explorer', 'explorer', 'explorer']]]
];
const ICONS: Record<string, string> = Object.fromEntries(NAV.flatMap(([, items]) => items.map(([label, , icon]) => [label, icon])));
// Schedule, Join and meeting details sit under Meetings in the breadcrumb.
const UNDER_MEETINGS = ['schedule', 'join', 'meeting'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <div class="mh-app">
      <aside class="mh-sidebar" aria-label="Main navigation">
        <div class="mh-brand"><span class="mh-logo" role="img" aria-label="Meet Hour"></span><small>SDK example · Angular</small></div>
        <nav class="mh-nav">
          @for (section of nav; track section[0]) {
            <div class="mh-nav-section">{{ section[0] }}</div>
            @for (item of section[1]; track item[1]) {
              <a [href]="'#/' + item[1]" [attr.aria-current]="current().nav === item[0] ? 'page' : null"><i [class]="'mh-ico mh-ico-' + item[2]" aria-hidden="true"></i>{{ item[0] }}</a>
            }
          }
        </nav>
      </aside>
      <div class="mh-main">
        <header class="mh-topbar">
          <div class="mh-row">
            <button type="button" class="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu"><i class="mh-ico mh-ico-menu" aria-hidden="true"></i></button>
            <ol class="mh-breadcrumb" aria-label="Breadcrumb">
              <li><a href="#/home">Meet Hour</a></li>
              @for (t of trail(); track t; let last = $last) {
                @if (last) { <li aria-current="page">{{ t }}</li> } @else { <li><a href="#/meetings">{{ t }}</a></li> }
              }
            </ol>
          </div>
          <div class="mh-topbar-actions">
            @if (backend.token()) { <span class="mh-badge mh-badge-success">Connected · {{ backend.user().email || 'your account' }}</span> }
            @else { <a class="mh-badge mh-badge-muted" href="#/settings">Not connected</a> }
            <button type="button" class="mh-icon-btn" data-mh-theme-toggle aria-label="Theme"></button>
          </div>
        </header>
        <main class="mh-content"><router-outlet /></main>
      </div>
    </div>`
})
export class App implements AfterViewInit {
  readonly backend = inject(Backend);
  readonly nav = NAV;
  readonly current = signal({ nav: 'Home', title: 'Welcome' });
  readonly trail = signal<string[]>(['Home']);

  constructor() {
    const router = inject(Router);
    router.events.subscribe(e => {
      if (!(e instanceof NavigationEnd)) return;
      let r = router.routerState.snapshot.root;
      while (r.firstChild) r = r.firstChild;
      if (r.data['nav']) {
        this.current.set({ nav: r.data['nav'], title: r.data['title'] });
        pageIcon.set(ICONS[r.data['nav']] || 'home');
        const path = r.routeConfig?.path || 'home';
        this.trail.set(path === 'home' ? ['Home'] : UNDER_MEETINGS.includes(path) ? ['Meetings', r.data['title']] : [r.data['nav']]);
      }
      document.querySelector('.mh-app')?.classList.remove('mh-nav-open');
      window.scrollTo(0, 0);
    });
    // Asks the Node.js backend for an access token if it has credentials.
    this.backend.start();
  }

  // meethour-ui.js draws the theme icon when it loads, before Angular has rendered the button.
  ngAfterViewInit() {
    window.MH?.setTheme(document.documentElement.getAttribute('data-theme') || 'light');
  }
}
