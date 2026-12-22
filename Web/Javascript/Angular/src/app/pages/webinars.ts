import { Component } from '@angular/core';

import { ApiError, PageBase, SHARED, settled } from '../ui';
import { arr, bool, browserTz, first, listFrom, num, objFrom, planMessage, text, timezones } from '../util';
import * as W from '../webinar';

const TABS: [string, string][] = [['overview', 'Overview'], ['registration', 'Registration'], ['registrants', 'Registrants'], ['payments', 'Payments'], ['people', 'People']];
const hash = (id: string, tab?: string) => `#/webinars?webinar=${encodeURIComponent(id)}${tab && tab !== 'overview' ? `&tab=${tab}` : ''}`;

@Component({
  selector: 'app-webinars',
  imports: [SHARED],
  template: `
    <mh-page title="Webinars" subtitle="Webinars with registration, panelists and an audience." [error]="error()" [notice]="notice()" [infos]="[info()].concat(data()?.pending || [])" [methods]="methods">
      @if (data()?.plan; as plan) { <div class="mh-alert mh-alert-warning" role="status"><strong>Webinars need the Webinar plan</strong>{{ plan }} <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div> }
      @if (id && data()?.webinar; as w) {
        <section class="mh-card">
          <div class="mh-card-header"><h2>{{ w.title }}</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/webinars">All webinars</a></div>
          <div class="mh-tabs" role="tablist">
            @for (t of tabs; track t[0]) { <a role="tab" [href]="hash(id, t[0])" [attr.aria-selected]="tab === t[0]">{{ t[1] }}</a> }
          </div>

          @if (tab === 'overview') {
            <dl class="mh-kv">
              <dt>Webinar ID</dt><dd class="mh-mono">{{ id }} <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="id">Copy</button></dd>
              <dt>Starts</dt><dd>{{ w.startAt }}</dd><dt>Ends</dt><dd>{{ w.endAt }}</dd><dt>Time zone</dt><dd>{{ w.timezone }}</dd>
            </dl>
            <h3 class="mh-mt">Role links</h3>
            <div class="mh-table-wrap"><table class="mh-table">
              <thead><tr><th>Role</th><th>Link</th><th><span class="mh-sr-only">Copy</span></th></tr></thead>
              <tbody>@for (l of data()!.links; track l.role) {
                <tr><td><span class="mh-badge">{{ l.role }}</span></td>
                  <td>@if (l.url) {<a class="mh-mono" [href]="l.url" target="_blank" rel="noopener">{{ l.url }}</a>} @else {<span class="mh-muted">{{ l.error || 'No link returned' }}</span>}</td>
                  <td class="mh-actions">@if (l.url) {<button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="l.url">Copy</button>}</td></tr>
              }</tbody>
            </table></div>
            <div class="mh-mt"><button type="button" class="mh-btn mh-btn-danger" (click)="remove()">Delete webinar</button></div>
          }

          @if (tab === 'registration') {
            @let r = data()!.registration;
            <form class="mh-form" (submit)="saveRegistration($event)">
              <div class="mh-form-row">
                <div class="mh-field"><label for="r-mode">Registration</label><select class="mh-select" id="r-mode" name="mode">@for (m of modes; track m[0]) {<option [value]="m[0]" [selected]="m[0] === r.mode">{{ m[1] }}</option>}</select></div>
                <div class="mh-field"><label for="r-url">External URL</label><input class="mh-input" id="r-url" name="external_url" type="url" [value]="r.external_url" placeholder="https://…"></div>
                <div class="mh-field"><label for="r-cap">Capacity</label><input class="mh-input" id="r-cap" name="capacity" type="number" min="0" [value]="r.capacity"><span class="mh-hint">Empty for no limit.</span></div>
                <div class="mh-field"><label for="r-close">Closes at</label><input class="mh-input" id="r-close" name="closes_at" type="datetime-local" [value]="r.closes_at"></div>
              </div>
              <label class="mh-check"><input type="checkbox" name="open" value="1" [checked]="r.open"> Registration open</label>
              <fieldset class="mh-fieldset"><legend>Fields</legend><div class="mh-form-row">
                @for (f of fieldKeys; track f[0]) {
                  <div class="mh-field"><label [for]="'r-f-' + f[0]">{{ f[1] }}</label><select class="mh-select" [id]="'r-f-' + f[0]" [name]="'field_' + f[0]">@for (o of levels; track o) {<option [value]="o" [selected]="r['field_' + f[0]] === o">{{ o }}</option>}</select></div>
                }
              </div></fieldset>
              <fieldset class="mh-fieldset"><legend>Custom questions</legend>
                @for (i of questionRows; track i) {
                  <div class="mh-form-row">
                    <div class="mh-field"><label [for]="'r-q-' + i">Question {{ i + 1 }}</label><input class="mh-input" [id]="'r-q-' + i" [name]="'q_label_' + i" [value]="r['q_label_' + i]"></div>
                    <div class="mh-field"><label [for]="'r-qt-' + i">Type</label><select class="mh-select" [id]="'r-qt-' + i" [name]="'q_type_' + i">@for (t of questionTypes; track t) {<option [value]="t" [selected]="r['q_type_' + i] === t">{{ t }}</option>}</select></div>
                    <div class="mh-field"><label [for]="'r-qo-' + i">Options (select)</label><input class="mh-input" [id]="'r-qo-' + i" [name]="'q_options_' + i" [value]="r['q_options_' + i]" placeholder="Yes, No"></div>
                    <label class="mh-check"><input type="checkbox" [name]="'q_required_' + i" value="1" [checked]="r['q_required_' + i]"> Required</label>
                  </div>
                }
              </fieldset>
              <div class="mh-field"><label for="r-hl">Highlights (one per line)</label><textarea class="mh-textarea" id="r-hl" name="highlights" rows="3" [value]="r.highlights"></textarea></div>
              <div class="mh-checks">
                <label class="mh-check"><input type="checkbox" name="show_speakers" value="1" [checked]="r.show_speakers"> Show speakers</label>
                <label class="mh-check"><input type="checkbox" name="show_host" value="1" [checked]="r.show_host"> Show host</label>
                <label class="mh-check"><input type="checkbox" name="show_seats_left" value="1" [checked]="r.show_seats_left"> Show seats left</label>
              </div>
              <fieldset class="mh-fieldset"><legend>Price</legend>
                <label class="mh-check"><input type="checkbox" name="free" value="1" [checked]="r.free"> Free</label>
                <div class="mh-form-row mh-mt">
                  <div class="mh-field"><label for="r-amt">Amount</label><input class="mh-input" id="r-amt" name="price_amount" type="number" min="0" step="0.01" [value]="r.price_amount"></div>
                  <div class="mh-field"><label for="r-cur">Currency</label><select class="mh-select" id="r-cur" name="price_currency">@for (c of currencies; track c) {<option [value]="c" [selected]="r.price_currency === c">{{ c.toUpperCase() }}</option>}</select></div>
                </div>
              </fieldset>
              <fieldset class="mh-fieldset"><legend>Reminders</legend><div class="mh-checks">
                @for (m of reminders; track m[0]) {<label class="mh-check"><input type="checkbox" name="reminder" [value]="m[0]" [checked]="r.reminders.includes(m[0])"> {{ m[1] }}</label>}
              </div></fieldset>
              <fieldset class="mh-fieldset"><legend>Banner</legend>
                @if (r.banner_url) { <p><img [src]="r.banner_url" alt="Current banner" style="max-width:100%;max-height:160px;border-radius:8px"></p><label class="mh-check"><input type="checkbox" name="remove_banner" value="1"> Remove the banner</label> }
                <div class="mh-field mh-mt"><label for="r-banner">Upload a banner</label><input class="mh-input" id="r-banner" name="banner" type="file" accept="image/*"></div>
              </fieldset>
              <div class="mh-form-actions"><button class="mh-btn">Save registration</button></div>
            </form>
          }

          @if (tab === 'registrants') {
            <div class="mh-row mh-between mh-mb"><span class="mh-muted">{{ data()!.registrants.length }} registrant(s)</span>
              <button type="button" class="mh-btn mh-btn-secondary mh-btn-sm" (click)="exportCsv()">Export CSV</button></div>
            @if (data()!.registrant; as x) {
              <div class="mh-card"><div class="mh-card-header"><h3>{{ x.name }}</h3><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="hash(id, 'registrants')">Close</a></div>
                <dl class="mh-kv"><dt>Email</dt><dd>{{ x.email }}</dd><dt>Join link</dt><dd>@if (x.joinUrl) {<a class="mh-mono" [href]="x.joinUrl" target="_blank" rel="noopener">{{ x.joinUrl }}</a> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="x.joinUrl">Copy</button>} @else {—}</dd></dl></div>
            }
            @if (!data()!.registrants.length) { <mh-empty heading="Nobody has registered yet" text="Add registrants below, or import a list." /> } @else {
              <form (submit)="bulkDelete($event)">
                <div class="mh-table-wrap"><table class="mh-table">
                  <thead><tr><th><span class="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Registered</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
                  <tbody>@for (x of data()!.registrants; track x.id) {
                    <tr><td><input type="checkbox" name="registrant_ids" [value]="x.id" [attr.aria-label]="'Select ' + x.name"></td><td>{{ x.name }}</td><td>{{ x.email }}</td><td>{{ x.at }}</td>
                      <td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="hash(id, 'registrants') + '&registrant=' + enc(x.id)">View</a>
                        <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="resend(x)">Resend e-mail</button>
                        <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="deleteRegistrant(x)">Delete</button></td></tr>
                  }</tbody>
                </table></div>
                <div class="mh-form-actions"><button class="mh-btn mh-btn-sm mh-btn-danger">Delete selected</button></div>
              </form>
            }
            <div class="mh-grid mh-grid-2 mh-mt">
              <form class="mh-form mh-card" (submit)="addRegistrant($event)">
                <h3>Add registrant</h3>
                <div class="mh-form-row">
                  <div class="mh-field"><label for="a-first">First name</label><input class="mh-input" id="a-first" name="first_name" required></div>
                  <div class="mh-field"><label for="a-last">Last name</label><input class="mh-input" id="a-last" name="last_name"></div>
                </div>
                <div class="mh-field"><label for="a-email">Email</label><input class="mh-input" id="a-email" name="email" type="email" required></div>
                <div class="mh-form-actions"><button class="mh-btn">Add registrant</button></div>
              </form>
              <form class="mh-form mh-card" (submit)="importRegistrants($event)">
                <h3>Import</h3>
                <div class="mh-field"><label for="imp-csv">CSV or pasted rows</label>
                  <textarea class="mh-textarea mh-mono" id="imp-csv" name="csv" rows="4" #csv placeholder="email,first_name,last_name"></textarea>
                  <span class="mh-hint">Or pick a file: <input type="file" accept=".csv,text/csv" aria-label="CSV file" (change)="readCsv($event, csv)"></span></div>
                <div class="mh-field"><label for="imp-group">Or a contact group</label>
                  <select class="mh-select" id="imp-group" name="contact_group_id"><option value="">None</option>@for (g of data()!.groups; track g.id) {<option [value]="g.id">{{ g.name }}</option>}</select></div>
                <div class="mh-form-actions"><button class="mh-btn">Import</button></div>
              </form>
            </div>
          }

          @if (tab === 'payments') {
            @if (!data()!.payments.length) { <mh-empty heading="No payments" text="Free webinars have no payments. Paid registrations appear here." /> } @else {
              <div class="mh-table-wrap"><table class="mh-table">
                <thead><tr><th>Name</th><th>Email</th><th>Amount</th><th>Gateway</th><th>Status</th><th>Paid at</th></tr></thead>
                <tbody>@for (p of data()!.payments; track $index) {<tr><td>{{ p.name }}</td><td>{{ p.email }}</td><td>{{ p.amount }}</td><td>{{ p.gateway }}</td><td><span class="mh-badge">{{ p.status }}</span></td><td>{{ p.paidAt }}</td></tr>}</tbody>
              </table></div>
            }
          }

          @if (tab === 'people') {
            @if (data()!.peopleNotice) { <div class="mh-alert mh-alert-info" role="status"><strong>Not deployed yet</strong>{{ data()!.peopleNotice }}</div> } @else {
              @if (!data()!.participants.length) { <mh-empty heading="No people yet" text="Add moderators, panelists, presenters and participants." /> } @else {
                <div class="mh-table-wrap"><table class="mh-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Role and destination</th><th>Join link</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
                  <tbody>@for (p of data()!.participants; track p.id) {
                    <tr><td>{{ p.name }}</td><td>{{ p.email }}</td>
                      <td><form class="mh-row" (submit)="updateParticipant($event, p)">
                        <label class="mh-sr-only" [for]="'pr-' + p.id">Role</label><select class="mh-select" [id]="'pr-' + p.id" name="role">@for (x of roles; track x) {<option [selected]="x === p.role">{{ x }}</option>}</select>
                        <label class="mh-sr-only" [for]="'pd-' + p.id">Destination</label><select class="mh-select" [id]="'pd-' + p.id" name="initial_destination"><option [selected]="p.destination === 'main'">main</option><option [selected]="p.destination === 'backstage'">backstage</option></select>
                        <button class="mh-btn mh-btn-sm mh-btn-secondary">Change</button></form></td>
                      <td>@if (p.joinUrl) {<button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="p.joinUrl">Copy link</button>} @else {—}</td>
                      <td class="mh-actions"><button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="removeParticipant(p)">Remove</button></td></tr>
                  }</tbody>
                </table></div>
              }
              <form class="mh-form mh-mt" (submit)="addParticipant($event)">
                <h3>Add a person</h3>
                <div class="mh-form-row">
                  <div class="mh-field"><label for="np-name">Name</label><input class="mh-input" id="np-name" name="name" required></div>
                  <div class="mh-field"><label for="np-email">Email</label><input class="mh-input" id="np-email" name="email" type="email"></div>
                  <div class="mh-field"><label for="np-role">Role</label><select class="mh-select" id="np-role" name="role">@for (x of roles; track x) {<option [selected]="x === 'panelist'">{{ x }}</option>}</select></div>
                  <div class="mh-field"><label for="np-dest">Starts in</label><select class="mh-select" id="np-dest" name="initial_destination"><option>main</option><option>backstage</option></select></div>
                </div>
                <label class="mh-check"><input type="checkbox" name="notify" value="1" checked> E-mail them their link</label>
                <div class="mh-form-actions"><button class="mh-btn">Add person</button></div>
              </form>
            }
          }
        </section>
      }
      <section class="mh-card">
        <div class="mh-card-header"><h2>Webinars</h2></div>
        @if (!backend.token()) { <mh-not-connected what="your webinars" /> }
        @else if (!data()?.rows?.length) { <mh-empty heading="No webinars yet" [text]="data()?.plan ? '' : 'Schedule one below.'" /> }
        @else {
          <div class="mh-table-wrap"><table class="mh-table">
            <thead><tr><th>Title</th><th>Starts</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>@for (w of data()!.rows; track $index) {
              <tr><td><strong>{{ w.title }}</strong><br><span class="mh-muted mh-mono">{{ w.id }}</span></td><td>{{ w.startAt }} <span class="mh-muted">{{ w.timezone }}</span></td>
                <td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="hash(w.id)">Open</a></td></tr>
            }</tbody>
          </table></div>
        }
      </section>
      <section class="mh-card">
        <div class="mh-card-header"><h2>Schedule a webinar</h2></div>
        <form class="mh-form" (submit)="schedule($event)">
          <div class="mh-field"><label for="w-title">Title</label><input class="mh-input" id="w-title" name="title" required placeholder="Product launch"></div>
          <div class="mh-form-row">
            <div class="mh-field"><label for="w-start">Starts</label><input class="mh-input" id="w-start" name="start_at" type="datetime-local" required></div>
            <div class="mh-field"><label for="w-end">Ends</label><input class="mh-input" id="w-end" name="end_at" type="datetime-local" required></div>
            <div class="mh-field"><label for="w-tz">Time zone</label><select class="mh-select" id="w-tz" name="timezone">@for (z of zones; track z) {<option [selected]="z === tz">{{ z }}</option>}</select></div>
          </div>
          <label class="mh-check"><input type="checkbox" name="visitors" value="1" checked> Audience (viewers watch, panelists can promote them)</label>
          <fieldset class="mh-fieldset"><legend>People</legend>
            @for (i of [0, 1, 2]; track i) {
              <div class="mh-form-row">
                <div class="mh-field"><label [for]="'p-name-' + i">Name</label><input class="mh-input" [id]="'p-name-' + i" name="person_name"></div>
                <div class="mh-field"><label [for]="'p-email-' + i">Email</label><input class="mh-input" [id]="'p-email-' + i" name="person_email" type="email"></div>
                <div class="mh-field"><label [for]="'p-role-' + i">Role</label><select class="mh-select" [id]="'p-role-' + i" name="person_role">@for (r of roles; track r) {<option [selected]="r === (i === 0 ? 'moderator' : 'panelist')">{{ r }}</option>}</select></div>
              </div>
            }
          </fieldset>
          <fieldset class="mh-fieldset"><legend>Registration</legend><div class="mh-form-row">
            <div class="mh-field"><label for="w-reg">Registration</label><select class="mh-select" id="w-reg" name="registration_mode">@for (m of modes; track m[0]) {<option [value]="m[0]">{{ m[1] }}</option>}</select></div>
            <div class="mh-field"><label for="w-cap">Capacity</label><input class="mh-input" id="w-cap" name="registration_capacity" type="number" min="0" placeholder="No limit"></div>
            <div class="mh-field"><label for="w-regurl">External URL</label><input class="mh-input" id="w-regurl" name="registration_url" type="url" placeholder="https://…"></div>
          </div></fieldset>
          <div class="mh-field"><label for="w-video">Pre-recorded video URL (optional)</label><input class="mh-input" id="w-video" name="video_url" type="url" placeholder="https://…/video.mp4"></div>
          <label class="mh-check"><input type="checkbox" name="notify" value="1"> Notify people (e-mail their role links)</label>
          <div class="mh-form-actions"><button class="mh-btn" [disabled]="!backend.token()">Schedule webinar</button></div>
        </form>
      </section>
    </mh-page>`
})
export class WebinarsPage extends PageBase<any> {
  enc = encodeURIComponent;
  hash = hash;
  tabs = TABS;
  roles = W.ROLES;
  fieldKeys = W.FIELD_KEYS;
  questionTypes = W.QUESTION_TYPES;
  reminders = W.REMINDERS;
  questionRows = Array.from({ length: W.QUESTION_ROWS }, (_, i) => i);
  levels = ['off', 'optional', 'required'];
  currencies = ['usd', 'eur', 'gbp', 'inr', 'aud', 'cad'];
  modes: [string, string][] = [['none', 'No registration'], ['page', 'Meet Hour registration page'], ['external', 'External page']];
  zones = timezones(null);
  tz = browserTz();
  methods = ['webinars.listWebinars', 'webinars.scheduleWebinar', 'webinars.viewWebinar', 'webinars.deleteWebinar', 'webinars.webinarToken',
    'webinars.viewRegistration', 'webinars.updateRegistration', 'webinars.uploadRegistrationMedia', 'webinars.createRegistrant', 'webinars.listRegistrants',
    'webinars.viewRegistrant', 'webinars.resendRegistrantEmail', 'webinars.deleteRegistrants', 'webinars.importRegistrants', 'webinars.exportRegistrants',
    'webinars.listWebinarPayments', 'webinars.listParticipants', 'webinars.addParticipant', 'webinars.updateParticipant', 'webinars.removeParticipant', 'contacts.listGroups'];
  get id() { return this.params['webinar'] || this.params['room'] || ''; }
  get tab() { return TABS.some(([k]) => k === this.params['tab']) ? this.params['tab'] : 'overview'; }

  async fetch() {
    if (!this.backend.token()) return null;
    const b = this.backend;
    const pending: string[] = [];
    // Methods the installed SDK doesn't have yet answer { pending }: shown as a notice, not an error.
    const note = <T>(r: { data?: T; error?: ApiError }) => { if (r.error?.pending) { pending.push(r.error.message); r.error = undefined; } return r; };
    const list = await settled(b.call(this.api.webinars.listWebinars()));
    const plan = planMessage(list.error);
    const err = (e?: ApiError | null) => { if (e && !this.error()) this.error.set(e); };
    if (!plan) err(list.error);
    const out: any = { plan, pending, links: [], registration: W.registrationValues({}), registrants: [], groups: [], registrant: null, payments: [], participants: [], peopleNotice: '',
      rows: listFrom(list.data, ['schedules', 'webinars', 'meetings', 'items']).map(w => ({ id: text(first(w, ['meeting_id', 'room'], null), ''), title: text(first(w, ['title', 'topic'], null)),
        startAt: text(first(w, ['startAt', 'start_time', 'start_at'], null)), timezone: text(w.timezone, '') })) };
    const id = this.id;
    if (!id) return out;
    const room = { room: id };
    const v = await settled(b.call(this.api.webinars.viewWebinar(room)));
    const w = objFrom(v.data, ['webinar', 'data']);
    out.webinar = { title: text(first(w, ['title', 'topic'], null), `Webinar ${id}`), startAt: text(first(w, ['startAt', 'start_time'], null)), endAt: text(first(w, ['endAt', 'end_time'], null)), timezone: text(w.timezone) };
    err(v.error);
    if (this.tab === 'overview') {
      const t = await Promise.all(W.ROLES.map(role => settled(b.call(this.api.webinars.webinarToken({ room: id, role, name: role === 'visitor' ? 'Audience' : `Example ${role}` })))));
      out.links = W.ROLES.map((role, i) => { const td: any = t[i].data || {}; return { role, url: first(td, ['url', 'join_url', 'link'], first(td.data || {}, ['url', 'join_url', 'link'], '')), error: t[i].error?.message || '' }; });
    } else if (this.tab === 'registration') {
      const r = note(await settled(b.sdkCall('viewRegistration', room)));
      err(r.error);
      out.registration = W.registrationValues(r.data || {});
    } else if (this.tab === 'registrants') {
      const reg = this.params['registrant'];
      const [r, g, one] = await Promise.all([settled(b.call(this.api.webinars.listRegistrants({ room: id, limit: 100, offset: 0 }))), settled(b.call(this.api.contacts.listGroups())),
        reg ? settled(b.sdkCall('viewRegistrant', { room: id, registrant_id: num(reg) || reg })).then(note) : Promise.resolve({ data: undefined, error: undefined })]);
      err(r.error || one.error);
      out.registrants = W.registrantRows(r.data);
      out.groups = listFrom(g.data, ['groups', 'contact_groups']).map(x => ({ id: x.id, name: text(x.name) }));
      if (one.data) { const x = objFrom(one.data, ['registrant']); out.registrant = { name: [x.first_name, x.last_name].filter(Boolean).join(' ') || text(x.name), email: text(x.email, ''), joinUrl: text(x.join_url, '') }; }
      if (!b.hasEndpoint('exportRegistrants')) pending.push(b.pendingMessage('exportRegistrants'));
    } else if (this.tab === 'payments') {
      const r = note(await settled(b.sdkCall('listWebinarPayments', room)));
      err(r.error);
      out.payments = W.paymentRows(r.data);
    } else if (this.tab === 'people') {
      const r = note(await settled(b.sdkCall('listParticipants', room)));
      if (W.isNotDeployed(r.error)) out.peopleNotice = W.PEOPLE_NOT_DEPLOYED; else err(r.error);
      out.participants = W.participantRows(r.data);
    }
    out.pending = [...new Set(pending)];
    return out;
  }

  // People actions: a 404 means portal PR #1581 isn't deployed on this API; shown as a notice, not an error.
  private people(p: Promise<unknown>) {
    return p.catch(e => { if (W.isNotDeployed(e)) throw { pending: true, message: W.PEOPLE_NOT_DEPLOYED }; throw e; });
  }
  private get room() { return { room: this.id }; }

  async remove() {
    if (await this.run(() => this.backend.call(this.api.webinars.deleteWebinar(this.room)), 'Webinar deleted.', { confirm: 'Delete this webinar? Registrants lose their links.', reload: false })) this.go('#/webinars');
  }
  saveRegistration(e: Event) {
    const f = this.values(e);
    const body: Record<string, any> = { ...this.room, ...W.registrationBody(f) };
    // A chosen banner is a File: the SDK then sends the request as multipart/form-data.
    if (f['banner'] instanceof Blob && f['banner'].size) body['banner'] = f['banner'];
    this.run(() => this.backend.sdkCall('updateRegistration', body), 'Registration saved.');
  }
  exportCsv() {
    // The SDK returns the CSV as text; the browser saves it as a .csv file.
    this.run(async () => this.backend.download(`webinar-${this.id}-registrants.csv`, String(await this.backend.sdkCall<string>('exportRegistrants', this.room) || '')), 'Registrants exported.', { reload: false });
  }
  bulkDelete(e: Event) {
    const ids = arr(this.values(e)['registrant_ids']).map(x => num(x) || x);
    this.run(async () => {
      if (!ids.length) throw new Error('Select at least one registrant.');
      await this.backend.sdkCall('deleteRegistrants', { ...this.room, registrant_ids: ids });
    }, 'Registrants deleted.', { confirm: 'Delete the selected registrants? They lose their join links.' });
  }
  resend(x: any) { this.run(() => this.backend.sdkCall('resendRegistrantEmail', { ...this.room, registrant_id: num(x.id) || x.id }), 'Registration e-mail sent again.'); }
  deleteRegistrant(x: any) { this.run(() => this.backend.sdkCall('deleteRegistrants', { ...this.room, registrant_id: num(x.id) || x.id }), 'Registrant deleted.', { confirm: `Delete ${x.name}? They lose their join link.` }); }
  addRegistrant(e: Event) {
    const v = this.values(e);
    this.run(() => this.backend.call(this.api.webinars.createRegistrant({ ...this.room, first_name: v['first_name'], last_name: v['last_name'], email: v['email'] })), 'Registrant added.');
  }
  async importRegistrants(e: Event) {
    const f = this.values(e);
    const body: Record<string, any> = { ...this.room };
    const rows = W.parseRegistrantsCsv(f['csv']);
    if (rows.length) body['registrants'] = rows;
    if (f['contact_group_id']) body['contact_group_id'] = num(f['contact_group_id']) || f['contact_group_id'];
    let summary = '';
    await this.run(async () => {
      if (!rows.length && !f['contact_group_id']) throw new Error('Paste rows with an email column, or choose a contact group.');
      summary = W.importSummary(await this.backend.sdkCall('importRegistrants', body));
    });
    if (summary) { this.notice.set(summary); window.MH.toast(summary, 'success'); }
  }
  readCsv(e: Event, target: HTMLTextAreaElement) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) f.text().then(t => { target.value = t; }); }
  addParticipant(e: Event) { const f = this.values(e); this.run(() => this.people(this.backend.sdkCall('addParticipant', { ...this.room, ...W.participantBody(f) })), 'Person added.'); }
  updateParticipant(e: Event, p: any) {
    const f = this.values(e);
    this.run(() => this.people(this.backend.sdkCall('updateParticipant', { ...this.room, participant_id: num(p.id) || p.id, role: f['role'], initial_destination: f['initial_destination'] === 'backstage' ? 'backstage' : 'main' })), 'Person updated.');
  }
  removeParticipant(p: any) {
    this.run(() => this.people(this.backend.sdkCall('removeParticipant', { ...this.room, participant_id: num(p.id) || p.id, notify: 1 })), 'Person removed.', { confirm: `Remove ${p.name} from this webinar? They are told by e-mail.` });
  }
  schedule(e: Event) {
    const v = this.values(e);
    this.run(async () => {
      const names = arr(v['person_name']), emails = arr(v['person_email']), roles = arr(v['person_role']);
      const people = names.map((n, i) => ({ name: n, email: emails[i] || '', role: roles[i] || 'participant' })).filter(p => p.name || p.email);
      const body: Record<string, any> = { title: v['title'], topic: v['title'], startAt: v['start_at'], endAt: v['end_at'], timezone: v['timezone'] || 'UTC', setup: { visitors: bool(v['visitors']) }, people, ...W.scheduleRegistration(v) };
      if (v['video_url']) Object.assign(body, { videoSource: 'url', videoUrl: v['video_url'] });
      const r: any = await this.backend.call(this.api.webinars.scheduleWebinar(body as any));
      const created = first(r, ['room', 'meeting_id'], first(r?.data || {}, ['room', 'meeting_id'], ''));
      if (created) this.go(hash(created));
    }, 'Webinar scheduled.');
  }
}
