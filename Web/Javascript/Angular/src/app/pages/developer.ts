import { Component, signal } from '@angular/core';
import { ENDPOINTS, MODULE_METHODS } from 'angular-meethour';
import type { EndpointName } from 'angular-meethour';

import { BACKEND } from '../backend.service';
import { PageBase, SHARED, toError } from '../ui';

@Component({
  selector: 'app-webhooks',
  imports: [SHARED],
  template: `
    <mh-page title="Webhooks" subtitle="Events Meet Hour sends to this example." [needsConnection]="false" [error]="error()"
      [methods]="['GET /api/webhooks/events (the Node.js example receives and verifies them with webhooks.verifySignature / parseEvent)']">
      <section class="mh-card">
        <div class="mh-card-header"><h2>Receiver</h2></div>
        <p>A browser cannot receive webhooks, so the Node.js example does it and checks the <code>X-Signature</code> header. Paste its URL in the portal under <strong>Developers &gt; Webhook Setup</strong>:</p>
        <p class="mh-mono">{{ url }} <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="url">Copy</button></p>
        <div class="mh-form-actions"><button type="button" class="mh-btn mh-btn-secondary" (click)="load()">Refresh</button></div>
      </section>
      <section class="mh-card">
        <div class="mh-card-header"><h2>Last {{ data()?.length || 0 }} events</h2><span class="mh-muted">Newest first (up to 50).</span></div>
        @if (!data()?.length) { <mh-empty heading="No events yet" text="Join or leave a meeting, or save a recording, to get one." /> } @else {
          <div class="mh-table-wrap"><table class="mh-table">
            <thead><tr><th>Event</th><th>Received</th><th>Signature</th><th>Payload</th></tr></thead>
            <tbody>@for (e of data()!; track $index) {
              <tr><td><strong>{{ e.type }}</strong><br><span class="mh-muted mh-mono">{{ e.id }}</span></td><td>{{ e.receivedAt }}</td>
                <td><span class="mh-badge" [class.mh-badge-success]="e.verified" [class.mh-badge-danger]="e.signature === 'invalid'" [class.mh-badge-muted]="!e.verified && e.signature !== 'invalid'">{{ e.signature }}</span></td>
                <td><details><summary>Show</summary><pre class="mh-code">{{ json(e.payload) }}</pre></details></td></tr>
            }</tbody>
          </table></div>
        }
      </section>
    </mh-page>`
})
export class WebhooksPage extends PageBase<any[]> {
  url = `${BACKEND}/webhooks/meethour`;
  async fetch() { return (await this.backend.webhookEvents()).events || []; }
}

const sample = (name: EndpointName) => JSON.stringify(Object.fromEntries(ENDPOINTS[name].required.map((k: string) => [k, ''])), null, 2);

// Lists every endpoint from the SDK's own table (ENDPOINTS / MODULE_METHODS) and calls it with api.call().
@Component({
  selector: 'app-explorer',
  imports: [SHARED],
  template: `
    <mh-page title="API Explorer" subtitle="Call any endpoint and see the raw request and response." [methods]="['api.call(name, body) with the SDK endpoint table']" [error]="error()">
      <section class="mh-card">
        <form class="mh-form" (submit)="send($event)">
          <div class="mh-field"><label for="x-name">Endpoint</label>
            <select class="mh-select" id="x-name" name="name" (change)="pick($any($event.target).value)">
              @for (m of modules; track m[0]) { <optgroup [label]="m[0]">@for (n of m[1]; track n) {<option [value]="n" [selected]="n === name()">{{ m[0] }}.{{ n }}</option>}</optgroup> }
            </select>
          </div>
          <p class="mh-hint mh-mono">{{ def().http }} {{ def().versioned ? '/api/v1.2/' : '/' }}{{ def().path }}</p>
          <p class="mh-hint">{{ def().optional.length ? 'Optional: ' + def().optional.join(', ') : 'No optional fields.' }}</p>
          <div class="mh-field"><label for="x-body">JSON body</label><textarea class="mh-textarea mh-mono" id="x-body" name="body" rows="10" spellcheck="false" [value]="body()"></textarea></div>
          <div class="mh-form-actions"><button class="mh-btn">Send</button></div>
        </form>
      </section>
      @if (result(); as r) {
        <section class="mh-card">
          <div class="mh-card-header"><h2>Response</h2><span class="mh-badge" [class.mh-badge-success]="r.ok" [class.mh-badge-danger]="!r.ok">{{ r.status }}</span></div>
          <pre class="mh-code">{{ json(r.data) }}</pre>
        </section>
      }
    </mh-page>`
})
export class ExplorerPage extends PageBase<null> {
  modules = Object.entries(MODULE_METHODS) as [string, readonly string[]][];
  name = signal<EndpointName>('upcomingMeetings');
  body = signal(sample('upcomingMeetings'));
  result = signal<null | { ok: boolean; status: string | number; data: unknown }>(null);
  def = () => ENDPOINTS[this.name()];
  async fetch() {
    const n = this.params['name'];
    if (n && n in ENDPOINTS) this.pick(n);
    return null;
  }
  pick(n: string) { this.name.set(n as EndpointName); this.body.set(sample(n as EndpointName)); this.result.set(null); }
  send(e: Event) {
    const v = this.values(e);
    this.body.set(v['body']);
    this.run(async () => {
      let parsed: object;
      try { parsed = v['body'].trim() ? JSON.parse(v['body']) : {}; } catch (err) { throw new Error(`The body is not valid JSON: ${(err as Error).message}`); }
      const name = this.name();
      if (name === 'login' || name === 'refreshToken') throw new Error(`${name} runs on the backend (POST /api/token): the browser never holds the client secret.`);
      try {
        this.result.set({ ok: true, status: 200, data: await this.backend.call(this.api.call(name, parsed)) });
      } catch (err) {
        const x = toError(err);
        this.result.set({ ok: false, status: x.status || 'error', data: x.body || { message: x.message } });
        throw err;
      }
    }, undefined, { reload: false });
  }
}
