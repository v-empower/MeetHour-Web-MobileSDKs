import { type ComponentType, useEffect } from 'react';

import { resetCalls } from './backend';
import { Notifications, Subscription } from './pages/Account';
import { Analytics, Recordings, Transcriptions } from './pages/Content';
import { Explorer, Webhooks } from './pages/Developer';
import { Join, MeetingDetails, Meetings, Schedule } from './pages/Meetings';
import { Contacts, Hosts } from './pages/People';
import { Home, Settings } from './pages/Start';
import { Webinars } from './pages/Webinars';
import { PageIcon, useRoute, useSession } from './ui';

type PageProps = { params: Record<string, string> };

const ROUTES: Record<string, { nav: string; title: string; component: ComponentType<PageProps> }> = {
  home: { nav: 'Home', title: 'Welcome', component: Home },
  settings: { nav: 'Settings', title: 'Settings', component: Settings },
  meetings: { nav: 'Meetings', title: 'Meetings', component: Meetings },
  meeting: { nav: 'Meetings', title: 'Meeting details', component: MeetingDetails },
  schedule: { nav: 'Schedule', title: 'Schedule', component: Schedule },
  join: { nav: 'Join', title: 'Join', component: Join },
  contacts: { nav: 'Contacts', title: 'Contacts', component: Contacts },
  hosts: { nav: 'Hosts', title: 'Hosts', component: Hosts },
  recordings: { nav: 'Recordings', title: 'Recordings', component: Recordings },
  transcriptions: { nav: 'Transcriptions', title: 'Transcriptions', component: Transcriptions },
  analytics: { nav: 'Analytics', title: 'Analytics', component: Analytics },
  webinars: { nav: 'Webinars', title: 'Webinars', component: Webinars },
  subscription: { nav: 'Subscription', title: 'Subscription', component: Subscription },
  notifications: { nav: 'Notifications', title: 'Notifications', component: Notifications },
  webhooks: { nav: 'Webhooks', title: 'Webhooks', component: Webhooks },
  explorer: { nav: 'API Explorer', title: 'API Explorer', component: Explorer }
};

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

export default function App() {
  const route = useRoute();
  const s = useSession();
  const page = ROUTES[route.name] || ROUTES.home;
  const Component = page.component;
  // meethour-ui.js draws the theme icon when it loads, before React has rendered the button.
  useEffect(() => { window.MH?.setTheme(document.documentElement.getAttribute('data-theme') || 'light'); }, []);
  useEffect(() => {
    resetCalls();
    document.querySelector('.mh-app')?.classList.remove('mh-nav-open');
    window.scrollTo(0, 0);
  }, [route.hash]);
  const name = ROUTES[route.name] ? route.name : 'home';
  const trail = name === 'home' ? ['Home'] : UNDER_MEETINGS.includes(name) ? ['Meetings', page.title] : [page.nav];
  return (
    <div className="mh-app">
      <aside className="mh-sidebar" aria-label="Main navigation">
        <div className="mh-brand"><span className="mh-logo" role="img" aria-label="Meet Hour" /><small>SDK example · React</small></div>
        <nav className="mh-nav">
          {NAV.map(([section, items]) => (
            <div key={section} style={{ display: 'contents' }}>
              <div className="mh-nav-section">{section}</div>
              {items.map(([label, key, icon]) => (
                <a key={key} href={`#/${key}`} aria-current={page.nav === label ? 'page' : undefined}><i className={`mh-ico mh-ico-${icon}`} aria-hidden="true" />{label}</a>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="mh-main">
        <header className="mh-topbar">
          <div className="mh-row">
            <button type="button" className="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu"><i className="mh-ico mh-ico-menu" aria-hidden="true" /></button>
            <ol className="mh-breadcrumb" aria-label="Breadcrumb">
              <li><a href="#/home">Meet Hour</a></li>
              {trail.map((t, i) => i === trail.length - 1
                ? <li key={t} aria-current="page">{t}</li>
                : <li key={t}><a href="#/meetings">{t}</a></li>)}
            </ol>
          </div>
          <div className="mh-topbar-actions">
            {s.token ? <span className="mh-badge mh-badge-success">Connected · {s.user.email || 'your account'}</span> : <a className="mh-badge mh-badge-muted" href="#/settings">Not connected</a>}
            <button type="button" className="mh-icon-btn" data-mh-theme-toggle aria-label="Theme" />
          </div>
        </header>
        <main className="mh-content">
          <PageIcon.Provider value={ICONS[page.nav] || 'home'}>
            <Component key={route.hash} params={route.params} />
          </PageIcon.Provider>
        </main>
      </div>
    </div>
  );
}
