import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet, Routes } from '@angular/router';

import { Backend } from './backend.service';
import { PAGES } from './pages';

export const routes: Routes = [
  ...PAGES.map(p => ({ path: p.path, component: p.component, data: { nav: p.nav, title: p.title } })),
  { path: '**', redirectTo: 'home' }
];

const NAV: [string, [string, string][]][] = [
  ['Start', [['Home', 'home'], ['Settings', 'settings']]],
  ['Meetings', [['Meetings', 'meetings'], ['Schedule', 'schedule'], ['Join', 'join']]],
  ['People', [['Contacts', 'contacts'], ['Hosts', 'hosts']]],
  ['Content', [['Recordings', 'recordings'], ['Transcriptions', 'transcriptions']]],
  ['Insights', [['Analytics', 'analytics']]],
  ['Webinars', [['Webinars', 'webinars']]],
  ['Account', [['Subscription', 'subscription'], ['Notifications', 'notifications']]],
  ['Developer', [['Webhooks', 'webhooks'], ['API Explorer', 'explorer']]]
];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <div class="mh-app">
      <aside class="mh-sidebar" aria-label="Main navigation">
        <div class="mh-brand"><img src="https://meethour.io/images/logo.SVG" alt="Meet Hour"><small>Meet Hour · Angular</small></div>
        <nav class="mh-nav">
          @for (section of nav; track section[0]) {
            <div class="mh-nav-section">{{ section[0] }}</div>
            @for (item of section[1]; track item[1]) { <a [href]="'#/' + item[1]" [attr.aria-current]="current().nav === item[0] ? 'page' : null">{{ item[0] }}</a> }
          }
        </nav>
      </aside>
      <div class="mh-main">
        <header class="mh-topbar">
          <div class="mh-row">
            <button type="button" class="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu">&#9776;</button>
            <span class="mh-title">{{ current().title }}</span>
          </div>
          <div class="mh-topbar-actions">
            @if (backend.token()) { <span class="mh-badge mh-badge-success">Connected as {{ backend.user().email || 'your account' }}</span> }
            @else { <a class="mh-badge mh-badge-muted" href="#/settings">Not connected</a> }
            <button type="button" class="mh-btn mh-btn-ghost" data-mh-theme-toggle aria-label="Theme">&#9728;</button>
          </div>
        </header>
        <main class="mh-content"><router-outlet /></main>
      </div>
    </div>`
})
export class App {
  readonly backend = inject(Backend);
  readonly nav = NAV;
  readonly current = signal({ nav: 'Home', title: 'Welcome' });

  constructor() {
    const router = inject(Router);
    router.events.subscribe(e => {
      if (!(e instanceof NavigationEnd)) return;
      let r = router.routerState.snapshot.root;
      while (r.firstChild) r = r.firstChild;
      if (r.data['nav']) this.current.set({ nav: r.data['nav'], title: r.data['title'] });
      document.querySelector('.mh-app')?.classList.remove('mh-nav-open');
      window.scrollTo(0, 0);
    });
    // Asks the Node.js backend for an access token if it has credentials.
    this.backend.start();
  }
}
