import { type ComponentType, useEffect } from 'react';

import { resetCalls } from './backend';
import { Notifications, Subscription } from './pages/Account';
import { Analytics, Recordings, Transcriptions } from './pages/Content';
import { Explorer, Webhooks } from './pages/Developer';
import { Join, MeetingDetails, Meetings, Schedule } from './pages/Meetings';
import { Contacts, Hosts } from './pages/People';
import { Home, Settings } from './pages/Start';
import { Webinars } from './pages/Webinars';
import { useRoute, useSession } from './ui';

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

export default function App() {
  const route = useRoute();
  const s = useSession();
  const page = ROUTES[route.name] || ROUTES.home;
  const Component = page.component;
  useEffect(() => {
    resetCalls();
    document.querySelector('.mh-app')?.classList.remove('mh-nav-open');
    window.scrollTo(0, 0);
  }, [route.hash]);
  return (
    <div className="mh-app">
      <aside className="mh-sidebar" aria-label="Main navigation">
        <div className="mh-brand"><img src="https://meethour.io/images/logo.SVG" alt="Meet Hour" /><small>Meet Hour · React</small></div>
        <nav className="mh-nav">
          {NAV.map(([section, items]) => (
            <div key={section} style={{ display: 'contents' }}>
              <div className="mh-nav-section">{section}</div>
              {items.map(([label, key]) => <a key={key} href={`#/${key}`} aria-current={page.nav === label ? 'page' : undefined}>{label}</a>)}
            </div>
          ))}
        </nav>
      </aside>
      <div className="mh-main">
        <header className="mh-topbar">
          <div className="mh-row">
            <button type="button" className="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu">&#9776;</button>
            <span className="mh-title">{page.title}</span>
          </div>
          <div className="mh-topbar-actions">
            {s.token ? <span className="mh-badge mh-badge-success">Connected as {s.user.email || 'your account'}</span> : <a className="mh-badge mh-badge-muted" href="#/settings">Not connected</a>}
            <button type="button" className="mh-btn mh-btn-ghost" data-mh-theme-toggle aria-label="Theme">&#9728;</button>
          </div>
        </header>
        <main className="mh-content">
          <Component key={route.hash} params={route.params} />
        </main>
      </div>
    </div>
  );
}
