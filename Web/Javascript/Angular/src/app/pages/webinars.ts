import { Component } from '@angular/core';

import { PageBase, SHARED, settled } from '../ui';
import { WEBINAR_ROLES, arr, bool, browserTz, first, listFrom, objFrom, planMessage, text, timezones } from '../util';

@Component({
  selector: 'app-webinars',
  imports: [SHARED],
  template: `
    <mh-page title="Webinars" subtitle="Webinars with registration, panelists and an audience." [error]="error()" [notice]="notice()"
      [methods]="['webinars.listWebinars', 'webinars.scheduleWebinar', 'webinars.viewWebinar', 'webinars.deleteWebinar', 'webinars.webinarToken', 'webinars.createRegistrant', 'webinars.listRegistrants']">
      @if (data()?.plan; as plan) { <div class="mh-alert mh-alert-warning" role="status"><strong>Webinars need the Webinar plan</strong>{{ plan }} <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div> }
      @if (data()?.webinar; as w) {
        <section class="mh-card">
          <div class="mh-card-header"><h2>{{ w.title }}</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/webinars">All webinars</a></div>
          <dl class="mh-kv"><dt>Room</dt><dd class="mh-mono">{{ room }}</dd><dt>Starts</dt><dd>{{ w.startAt }}</dd><dt>Ends</dt><dd>{{ w.endAt }}</dd><dt>Time zone</dt><dd>{{ w.timezone }}</dd></dl>
          <h3 class="mh-mt">Role links</h3>
          <div class="mh-table-wrap"><table class="mh-table">
            <thead><tr><th>Role</th><th>Link</th><th><span class="mh-sr-only">Copy</span></th></tr></thead>
            <tbody>@for (l of data()!.links; track l.role) {
              <tr><td><span class="mh-badge">{{ l.role }}</span></td>
                <td>@if (l.url) {<a class="mh-mono" [href]="l.url" target="_blank" rel="noopener">{{ l.url }}</a>} @else {<span class="mh-muted">{{ l.error || 'No link returned' }}</span>}</td>
                <td class="mh-actions">@if (l.url) {<button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="l.url">Copy</button>}</td></tr>
            }</tbody>
          </table></div>
          <h3 class="mh-mt">Registrants</h3>
          @if (!data()!.registrants.length) { <p class="mh-muted">Nobody has registered yet.</p> } @else {
            <div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Name</th><th>Email</th><th>Registered</th></tr></thead>
              <tbody>@for (r of data()!.registrants; track $index) {<tr><td>{{ r.name }}</td><td>{{ r.email }}</td><td>{{ r.at }}</td></tr>}</tbody></table></div>
          }
          <form class="mh-form mh-mt" (submit)="addRegistrant($event)">
            <h3>Add registrant</h3>
            <div class="mh-form-row">
              <div class="mh-field"><label for="r-first">First name</label><input class="mh-input" id="r-first" name="first_name" required></div>
              <div class="mh-field"><label for="r-last">Last name</label><input class="mh-input" id="r-last" name="last_name"></div>
              <div class="mh-field"><label for="r-email">Email</label><input class="mh-input" id="r-email" name="email" type="email" required></div>
            </div>
            <div class="mh-form-actions"><button class="mh-btn">Add registrant</button></div>
          </form>
          <div class="mh-mt"><button type="button" class="mh-btn mh-btn-danger" (click)="remove()">Delete webinar</button></div>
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
              <tr><td><strong>{{ w.title }}</strong><br><span class="mh-muted mh-mono">{{ w.room }}</span></td><td>{{ w.startAt }} <span class="mh-muted">{{ w.timezone }}</span></td>
                <td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/webinars?room=' + enc(w.room)">Open</a></td></tr>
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
          <div class="mh-field"><label for="w-video">Pre-recorded video URL (optional)</label><input class="mh-input" id="w-video" name="video_url" type="url" placeholder="https://…/video.mp4"></div>
          <div class="mh-form-actions"><button class="mh-btn" [disabled]="!backend.token()">Schedule webinar</button></div>
        </form>
      </section>
    </mh-page>`
})
export class WebinarsPage extends PageBase<any> {
  enc = encodeURIComponent;
  roles = WEBINAR_ROLES;
  zones = timezones(null);
  tz = browserTz();
  get room() { return this.params['room'] || ''; }
  async fetch() {
    if (!this.backend.token()) return null;
    const w = this.api.webinars;
    const list = await settled(this.backend.call(w.listWebinars()));
    const plan = planMessage(list.error);
    if (!plan && list.error) this.error.set(list.error);
    const out: any = { plan, webinar: null, registrants: [], links: [],
      rows: listFrom(list.data, ['schedules', 'webinars', 'meetings', 'items']).map(x => ({ room: text(first(x, ['room', 'meeting_id'], null), ''), title: text(first(x, ['title', 'topic'], null)), startAt: text(first(x, ['startAt', 'start_time', 'start_at'], null)), timezone: text(x.timezone, '') })) };
    if (!this.room) return out;
    const room = this.room;
    const [view, regs, ...tokens] = await Promise.all([settled(this.backend.call(w.viewWebinar({ room }))), settled(this.backend.call(w.listRegistrants({ room, limit: 50, offset: 0 }))),
      ...WEBINAR_ROLES.map(role => settled(this.backend.call(w.webinarToken({ room, role, name: role === 'visitor' ? 'Audience' : `Example ${role}` }))))]);
    const err = view.error || regs.error;
    if (err) this.error.set(err);
    const v = objFrom(view.data, ['webinar', 'data']);
    out.webinar = { title: text(first(v, ['title', 'topic'], null)), startAt: text(first(v, ['startAt', 'start_time'], null)), endAt: text(first(v, ['endAt', 'end_time'], null)), timezone: text(v.timezone) };
    out.registrants = listFrom(regs.data, ['registrants']).map(r => ({ name: [r.first_name, r.last_name].filter(Boolean).join(' ') || text(r.name), email: text(r.email, ''), at: text(first(r, ['registered_at', 'created_at'], null)) }));
    out.links = WEBINAR_ROLES.map((role, i) => {
      const td: any = tokens[i].data || {};
      return { role, url: first(td, ['url', 'join_url', 'link'], first(td.data || {}, ['url', 'join_url', 'link'], '')), error: tokens[i].error?.message || '' };
    });
    return out;
  }
  addRegistrant(e: Event) {
    const v = this.values(e);
    this.run(() => this.backend.call(this.api.webinars.createRegistrant({ room: this.room, first_name: v['first_name'], last_name: v['last_name'], email: v['email'] })), 'Registrant added.');
  }
  async remove() {
    if (await this.run(() => this.backend.call(this.api.webinars.deleteWebinar({ room: this.room })), 'Webinar deleted.', { confirm: 'Delete this webinar? Registrants lose their links.', reload: false })) this.go('#/webinars');
  }
  schedule(e: Event) {
    const v = this.values(e);
    this.run(async () => {
      const names = arr(v['person_name']), emails = arr(v['person_email']), roles = arr(v['person_role']);
      const people = names.map((n, i) => ({ name: n, email: emails[i] || '', role: roles[i] || 'participant' })).filter(p => p.name || p.email);
      const body: Record<string, any> = { title: v['title'], topic: v['title'], startAt: v['start_at'], endAt: v['end_at'], timezone: v['timezone'] || 'UTC', setup: { visitors: bool(v['visitors']) }, people };
      if (v['video_url']) Object.assign(body, { videoSource: 'url', videoUrl: v['video_url'] });
      const r: any = await this.backend.call(this.api.webinars.scheduleWebinar(body as any));
      const room = first(r, ['room'], first(r?.data || {}, ['room', 'meeting_id'], ''));
      if (room) this.go(`#/webinars?room=${encodeURIComponent(room)}`);
    }, 'Webinar scheduled.');
  }
}
