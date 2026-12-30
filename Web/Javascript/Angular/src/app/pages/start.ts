import { Component } from '@angular/core';

import { BACKEND, BackendConfig } from '../backend.service';
import { PageBase, SHARED, settled } from '../ui';
import { first, listFrom, meetingRow, num, objFrom } from '../util';

const startOf = (m: any) => String(first(m, ['start_time', 'meeting_at'], ''));

@Component({
  selector: 'app-home',
  imports: [SHARED],
  template: `
    <mh-page title="Welcome" subtitle="Connect your Meet Hour developer account, then schedule your first meeting." [methods]="['account.getUserDetails', 'account.getDashboard', 'meetings.upcomingMeetings']" [error]="error()">
      @if (!backend.token()) {
        <section class="mh-card">
          <div class="mh-card-header"><h2>Connect your account</h2><span class="mh-badge mh-badge-muted">Not connected</span></div>
          <p class="mh-muted">This app runs in the browser. It asks the Node.js example ({{ backendUrl }}) for an access token and keeps it in memory; the client secret and password stay on that server.</p>
          <div class="mh-form-actions mh-mt"><a class="mh-btn" href="#/settings"><i class="mh-ico mh-ico-settings" aria-hidden="true"></i>Open Settings</a></div>
        </section>
      } @else if (data(); as d) {
        <section class="mh-next-meeting" aria-label="Next meeting">
          @if (d.next; as n) {
            <div>
              <div class="mh-next-meeting-label">Next meeting</div>
              <div class="mh-next-meeting-title">{{ n.topic }}</div>
              <div class="mh-next-meeting-meta">{{ meta(n) }}</div>
            </div>
            <div class="mh-btn-group">
              <a class="mh-btn mh-btn-light" [href]="'#/join?meeting_id=' + enc(n.meetingId)"><i class="mh-ico mh-ico-join" aria-hidden="true"></i>Join now</a>
              <a class="mh-btn mh-btn-secondary" href="#/meetings">All meetings</a>
            </div>
          } @else {
            <div>
              <div class="mh-next-meeting-label">Next meeting</div>
              <div class="mh-next-meeting-title">No upcoming meetings</div>
              <div class="mh-next-meeting-meta mh-empty-next">Schedule one and it shows here.</div>
            </div>
            <div class="mh-btn-group">
              <a class="mh-btn mh-btn-light" href="#/schedule"><i class="mh-ico mh-ico-plus" aria-hidden="true"></i>Schedule a meeting</a>
              <a class="mh-btn mh-btn-secondary" href="#/meetings">All meetings</a>
            </div>
          }
        </section>
      }
      <div class="mh-quick-actions">
        @for (q of quick; track q[0]) {
          <a class="mh-quick" [href]="q[0]"><span [class]="'mh-icon-chip mh-icon-chip-sm mh-icon-chip-' + q[2]"><i [class]="'mh-ico mh-ico-' + q[1]" aria-hidden="true"></i></span><span>{{ q[3] }}<small>{{ q[4] }}</small></span></a>
        }
      </div>
      @if (data(); as d) {
        <div class="mh-grid mh-grid-3">
          @for (s of d.stats; track s[0]) { <div class="mh-card mh-stat"><span class="mh-stat-label">{{ s[0] }}</span><span class="mh-stat-value">{{ s[1] }}</span></div> }
        </div>
      }
      <section class="mh-card">
        <div class="mh-card-header"><h2>Next steps</h2></div>
        <ol>
          <li><a href="#/settings">Connect</a> through the Node.js backend.</li>
          <li><a href="#/schedule">Schedule a meeting</a>, then <a href="#/join">join it</a> as moderator, participant or guest.</li>
          <li>See <a href="#/webhooks">webhooks</a> the backend received.</li>
          <li>Try any endpoint in the <a href="#/explorer">API Explorer</a>.</li>
        </ol>
        <div class="mh-form-actions mh-mt"><a class="mh-btn" href="#/schedule">Next: schedule a meeting</a></div>
      </section>
    </mh-page>`
})
export class HomePage extends PageBase<{ next: ReturnType<typeof meetingRow> | null; stats: [string, number][] } | null> {
  backendUrl = BACKEND;
  enc = encodeURIComponent;
  quick = [['#/schedule', 'schedule', 'light', 'Schedule a meeting', 'Now or for later'], ['#/join', 'join', 'warning', 'Join a meeting', 'By meeting ID'],
    ['#/contacts', 'contacts', 'success', 'Contacts', 'People you invite'], ['#/recordings', 'recordings', 'violet', 'Recordings', 'Cloud recordings']];
  meta(n: ReturnType<typeof meetingRow>) { return [n.when.day, n.when.time, n.duration, n.meetingId].filter(Boolean).join(' · '); }
  async fetch() {
    if (!this.backend.token()) return null;
    const [, dash, upcoming] = await Promise.all([settled(this.backend.call(this.api.account.getUserDetails())), settled(this.backend.call(this.api.account.getDashboard())),
      settled(this.backend.call(this.api.meetings.upcomingMeetings({ limit: 10, page: 1 })))]);
    if (dash.error || upcoming.error) this.error.set(dash.error || upcoming.error || null);
    const d = objFrom(dash.data, ['data']);
    // "Next meeting" card: the earliest of the first page of upcoming meetings.
    const next = listFrom(upcoming.data, ['meetings']).slice().sort((a, b) => startOf(a).localeCompare(startOf(b)))[0];
    return {
      next: next ? meetingRow(next) : null,
      stats: [['Upcoming meetings', num(first(d, ['total_upcoming_meeting', 'upcoming_meetings'], 0))], ['Contacts', num(first(d, ['total_user_contacts', 'contacts'], 0))],
        ['Recordings', num(first(d, ['total_user_recordings', 'recordings'], 0))]] as [string, number][]
    };
  }
}

@Component({
  selector: 'app-settings',
  imports: [SHARED],
  template: `
    <mh-page title="Settings" subtitle="Your Meet Hour developer credentials. They stay on this server." [needsConnection]="false"
      [methods]="['auth.login (on the backend, POST /api/token)', 'auth.refreshToken (on the backend)']" [error]="error()" [notice]="notice()">
      <section class="mh-card">
        <div class="mh-card-header"><h2>Token backend</h2>
          @if (backend.token()) { <span class="mh-badge mh-badge-success">Connected as {{ backend.user().email }}</span> } @else { <span class="mh-badge mh-badge-muted">Not connected</span> }
        </div>
        <p class="mh-muted">The client ID, client secret, username and password live in the Node.js example's <code>.env</code>. This app never sees them: it asks that server for an access token and keeps it in memory until you reload.</p>
        @if (data(); as c) {
          <dl class="mh-kv">
            <dt>Backend URL</dt><dd class="mh-mono">{{ backendUrl }}</dd>
            <dt>Credentials on the backend</dt><dd>{{ c.configured ? 'Yes' : 'No: fill in NodeJS/.env' }}</dd>
            <dt>API key (conference script)</dt><dd>{{ c.api_key ? 'Set' : 'Not set' }}</dd>
            <dt>API base URL</dt><dd class="mh-mono">{{ c.base_url }}</dd>
          </dl>
        } @else if (!loading()) { <mh-empty heading="Backend not reachable" [text]="'Start the Node.js example on ' + backendUrl + '.'" /> }
        <div class="mh-form-actions mh-mt">
          <button type="button" class="mh-btn" [disabled]="!data()?.configured" (click)="run(connect, 'Connected.')">{{ backend.token() ? 'Reconnect' : 'Save & connect' }}</button>
          @if (backend.token()) { <button type="button" class="mh-btn mh-btn-secondary" (click)="run(disconnect, 'Disconnected. The access token was dropped from memory.')">Disconnect</button> }
        </div>
      </section>
    </mh-page>`
})
export class SettingsPage extends PageBase<BackendConfig> {
  backendUrl = BACKEND;
  connect = () => this.backend.connect();
  disconnect = async () => this.backend.disconnect();
  fetch() { return this.backend.loadConfig(); }
}
