import { Component } from '@angular/core';

import { BACKEND, BackendConfig } from '../backend.service';
import { PageBase, SHARED, settled } from '../ui';
import { first, num, objFrom } from '../util';

@Component({
  selector: 'app-home',
  imports: [SHARED],
  template: `
    <mh-page title="Welcome" subtitle="Connect your Meet Hour developer account, then schedule your first meeting." [methods]="['account.getUserDetails', 'account.getDashboard']" [error]="error()">
      @if (data(); as d) {
        <div class="mh-grid mh-grid-3 mh-mb">
          @for (s of d; track s[0]) { <div class="mh-card mh-stat"><span class="mh-stat-label">{{ s[0] }}</span><span class="mh-stat-value">{{ s[1] }}</span></div> }
        </div>
      }
      <section class="mh-card">
        <div class="mh-card-header"><h2>Connection</h2>
          @if (backend.token()) { <span class="mh-badge mh-badge-success">Connected</span> } @else { <span class="mh-badge mh-badge-muted">Not connected</span> }
        </div>
        @if (backend.token()) {
          <dl class="mh-kv"><dt>Account</dt><dd>{{ backend.user().email }}</dd><dt>Backend</dt><dd class="mh-mono">{{ backendUrl }}</dd></dl>
        } @else {
          <p class="mh-muted">This app runs in the browser. It asks the Node.js example ({{ backendUrl }}) for an access token and keeps it in memory; the client secret and password stay on that server.</p>
        }
      </section>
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
export class HomePage extends PageBase<[string, number][] | null> {
  backendUrl = BACKEND;
  async fetch() {
    if (!this.backend.token()) return null;
    const [, dash] = await Promise.all([settled(this.backend.call(this.api.account.getUserDetails())), settled(this.backend.call(this.api.account.getDashboard()))]);
    if (dash.error) this.error.set(dash.error);
    const d = objFrom(dash.data, ['data']);
    return [['Upcoming meetings', num(first(d, ['total_upcoming_meeting', 'upcoming_meetings'], 0))], ['Contacts', num(first(d, ['total_user_contacts', 'contacts'], 0))],
      ['Recordings', num(first(d, ['total_user_recordings', 'recordings'], 0))]] as [string, number][];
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
