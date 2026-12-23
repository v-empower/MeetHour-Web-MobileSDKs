// Route table: one entry per page of Web/_shared/PAGES.md.
import { NotificationsPage, SubscriptionPage } from './pages/account';
import { AnalyticsPage, RecordingsPage, TranscriptionsPage } from './pages/content';
import { ExplorerPage, WebhooksPage } from './pages/developer';
import { JoinPage, MeetingPage, MeetingsPage, SchedulePage } from './pages/meetings';
import { ContactsPage, HostsPage } from './pages/people';
import { HomePage, SettingsPage } from './pages/start';
import { WebinarsPage } from './pages/webinars';

export const PAGES = [
  { path: 'home', nav: 'Home', title: 'Welcome', component: HomePage },
  { path: 'settings', nav: 'Settings', title: 'Settings', component: SettingsPage },
  { path: 'meetings', nav: 'Meetings', title: 'Meetings', component: MeetingsPage },
  { path: 'meeting', nav: 'Meetings', title: 'Meeting details', component: MeetingPage },
  { path: 'schedule', nav: 'Schedule', title: 'Schedule', component: SchedulePage },
  { path: 'join', nav: 'Join', title: 'Join', component: JoinPage },
  { path: 'contacts', nav: 'Contacts', title: 'Contacts', component: ContactsPage },
  { path: 'hosts', nav: 'Hosts', title: 'Hosts', component: HostsPage },
  { path: 'recordings', nav: 'Recordings', title: 'Recordings', component: RecordingsPage },
  { path: 'transcriptions', nav: 'Transcriptions', title: 'Transcriptions', component: TranscriptionsPage },
  { path: 'analytics', nav: 'Analytics', title: 'Analytics', component: AnalyticsPage },
  { path: 'webinars', nav: 'Webinars', title: 'Webinars', component: WebinarsPage },
  { path: 'subscription', nav: 'Subscription', title: 'Subscription', component: SubscriptionPage },
  { path: 'notifications', nav: 'Notifications', title: 'Notifications', component: NotificationsPage },
  { path: 'webhooks', nav: 'Webhooks', title: 'Webhooks', component: WebhooksPage },
  { path: 'explorer', nav: 'API Explorer', title: 'API Explorer', component: ExplorerPage }
];
