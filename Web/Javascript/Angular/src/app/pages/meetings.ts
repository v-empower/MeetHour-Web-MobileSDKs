import { Component, signal } from '@angular/core';
import { MeetHourMeeting } from 'angular-meethour';

import { PageBase, SHARED, settled } from '../ui';
import { TOOL_KEYS, arr, bool, browserTz, contactName, first, initials, listFrom, meetingRow, minutesOf, num, objFrom, recurrenceValues, setting, text, timezones, to12h, toDmy, yesNo } from '../util';

const LISTS: Record<string, 'upcomingMeetings' | 'completedMeetings' | 'missedMeetings' | 'archivedMeetings'> = {
  upcoming: 'upcomingMeetings', completed: 'completedMeetings', missed: 'missedMeetings', archived: 'archivedMeetings'
};
type Row = ReturnType<typeof meetingRow>;
const enc = encodeURIComponent;

@Component({
  selector: 'app-meetings',
  imports: [SHARED],
  template: `
    <mh-page title="Meetings" subtitle="Upcoming, past, missed and archived meetings." [headerLink]="['#/schedule', 'Schedule a meeting', 'plus']" [error]="error()" [notice]="notice()"
      [methods]="['meetings.upcomingMeetings', 'meetings.completedMeetings', 'meetings.missedMeetings', 'meetings.archivedMeetings', 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)']">
      <section class="mh-card">
        <div class="mh-tabs" role="tablist" aria-label="Meeting lists">
          @for (t of tabs; track t[0]) { <a role="tab" [href]="'#/meetings?tab=' + t[0]" [attr.aria-selected]="tab === t[0]">{{ t[1] }}</a> }
        </div>
        @if (!backend.token()) { <mh-not-connected what="your meetings" /> }
        @else if (!data()?.rows?.length) { <mh-empty [heading]="'No ' + tab + ' meetings'" [text]="tab === 'upcoming' ? 'Schedule one to see it here.' : ''" /> }
        @else {
          <div class="mh-list-toolbar"><span class="mh-muted" style="font-size:.8125rem">Times in each meeting's time zone</span></div>
          <div class="mh-meetings">
            <div class="mh-meeting-head"><span>When</span><span>Meeting</span><span>Your role</span><span>Actions</span></div>
            @for (m of data()!.rows; track m.meetingId) {
              <div class="mh-meeting-row">
                <div class="mh-when"><span class="mh-when-day">{{ m.when.day }}</span><span class="mh-when-time">{{ whenTime(m) }}</span></div>
                <div class="mh-meeting-main">
                  <span class="mh-meeting-initials" aria-hidden="true">{{ m.initials }}</span>
                  <div class="mh-meeting-text">
                    <a class="mh-meeting-title" [href]="'#/meeting?meeting_id=' + enc(m.meetingId)">{{ m.topic }}</a>
                    <span class="mh-meeting-meta">
                      <span class="mh-mono">{{ m.meetingId }}</span>
                      <button type="button" class="mh-link-btn" [attr.data-mh-copy]="m.meetingId" aria-label="Copy meeting ID">Copy</button>
                      @if (m.recurring) { <span class="mh-badge">Recurring · {{ m.recurring }}</span> }
                      @if (m.timezone) { <span class="mh-muted">{{ m.timezone }}</span> }
                    </span>
                  </div>
                </div>
                <div class="mh-meeting-role">@if (m.organizer) { <span class="mh-badge mh-badge-success">Organizer</span> } @else { <span class="mh-badge mh-badge-violet">Invited</span> }</div>
                <div class="mh-meeting-actions">
                  @if (tab === 'upcoming') { <a class="mh-btn mh-btn-sm" [href]="'#/join?meeting_id=' + enc(m.meetingId)">Join</a> }
                  <a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/meeting?meeting_id=' + enc(m.meetingId)">View</a>
                  @if (m.organizer) {
                    @if (tab === 'upcoming') { <a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/schedule?meeting_id=' + enc(m.meetingId)">Edit</a> }
                    @if (tab !== 'archived') { <button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" (click)="archive(m)">Archive</button> }
                    <button type="button" class="mh-btn mh-btn-sm mh-btn-danger-outline" (click)="remove(m)">Delete</button>
                  } @else if (tab === 'upcoming') {
                    <button type="button" class="mh-btn mh-btn-sm mh-btn-danger-outline" (click)="decline(m)">Decline</button>
                  }
                </div>
              </div>
            }
          </div>
        }
        <mh-pager [base]="'#/meetings?tab=' + tab" [page]="page" [total]="data()?.total || 1" />
      </section>
    </mh-page>`
})
export class MeetingsPage extends PageBase<{ rows: Row[]; total: number }> {
  enc = enc;
  whenTime = (m: Row) => [m.when.time, m.duration].filter(Boolean).join(' · ');
  tabs = [['upcoming', 'Upcoming'], ['completed', 'Completed'], ['missed', 'Missed'], ['archived', 'Archived']];
  get tab() { return LISTS[this.params['tab']] ? this.params['tab'] : 'upcoming'; }
  get page() { return Math.max(1, num(this.params['page'], 1)); }
  async fetch() {
    if (!this.backend.token()) return { rows: [], total: 1 };
    const r: any = await this.backend.call(this.api.meetings[LISTS[this.tab]]({ limit: 10, page: this.page }));
    return { rows: listFrom(r, ['meetings', 'archived_meetings']).map(meetingRow), total: Math.max(1, num(first(r, ['total_pages'], first(r.data || {}, ['total_pages'], 1)), 1)) };
  }
  // cancelMeeting is the invitee's decline: the API answers 403 to the organizer.
  decline(m: Row) { this.run(() => this.backend.call(this.api.meetings.cancelMeeting({ meeting_id: m.meetingId })), 'Meeting declined.', { confirm: `Decline "${m.topic}"? The organizer is told you won't attend.` }); }
  archive(m: Row) { this.run(() => this.backend.call(this.api.meetings.archiveMeeting({ id: num(m.id) || m.id, meeting_id: m.meetingId })), 'Meeting archived.', { confirm: `Archive "${m.topic}"? It moves to the Archived tab.` }); }
  remove(m: Row) { this.run(() => this.backend.call(this.api.meetings.deleteMeeting({ meeting_id: m.meetingId })), 'Meeting deleted.', { confirm: `Delete "${m.topic}" (${m.meetingId}) and all its occurrences? This can't be undone.` }); }
}

const tools = (m: any): [string, string][] => TOOL_KEYS.map(([label, key]) => [label, yesNo(setting(m, key))]);

@Component({
  selector: 'app-meeting',
  imports: [SHARED],
  template: `
    <mh-page title="Meeting details" subtitle="What the meeting is, who is invited, and its occurrences." [error]="error()" [notice]="notice()"
      [methods]="['meetings.viewMeeting', 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)', 'meetings.updateOccurrence', 'meetings.deleteOccurrence']">
      @if (data(); as d) {
        <section class="mh-card">
          <div class="mh-card-header"><h2>{{ d.row.topic }}</h2>
            <span class="mh-btn-group"><a class="mh-btn mh-btn-sm" [href]="'#/join?meeting_id=' + enc(id)">Join</a>@if (d.row.organizer) {<a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/schedule?meeting_id=' + enc(id)">Edit</a>}</span>
          </div>
          <dl class="mh-kv">
            <dt>Topic</dt><dd>{{ d.row.topic }}</dd>
            <dt>Meeting ID</dt><dd class="mh-mono">{{ id }} <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="id">Copy</button></dd>
            <dt>Passcode</dt><dd>{{ d.passcode }}</dd><dt>Starts</dt><dd>{{ d.row.starts }}</dd><dt>Time zone</dt><dd>{{ d.timezone }}</dd>
            <dt>Duration</dt><dd>{{ d.row.duration }}</dd><dt>Agenda</dt><dd>{{ d.agenda }}</dd><dt>Recurring</dt><dd>{{ d.row.recurring || 'No' }}</dd>
            <dt>Join link</dt><dd>@if (d.link) {<a [href]="d.link" target="_blank" rel="noopener">{{ d.link }}</a> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="d.link">Copy</button>} @else {—}</dd>
            @for (t of d.tools; track t[0]) { <dt>{{ t[0] }}</dt><dd>{{ t[1] }}</dd> }
          </dl>
          <div class="mh-form-actions mh-mt">
            @if (d.row.organizer) {
              <button type="button" class="mh-btn mh-btn-secondary" (click)="archive()">Archive meeting</button>
              <button type="button" class="mh-btn mh-btn-danger" (click)="remove()">Delete meeting</button>
            } @else {
              <button type="button" class="mh-btn mh-btn-secondary" (click)="decline()">Decline</button>
            }
          </div>
        </section>
        <section class="mh-card">
          <div class="mh-card-header"><h2>Invitees</h2></div>
          @if (!d.attendees.length) { <p class="mh-muted">Nobody is invited yet.</p> } @else {
            <div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
              <tbody>@for (a of d.attendees; track $index) {<tr><td>{{ a.name }}</td><td>{{ a.email }}</td><td>{{ a.role }}</td></tr>}</tbody></table></div>
          }
        </section>
        @if (d.row.organizer && (d.row.recurring || d.occurrences.length > 1)) {
          <section class="mh-card">
            <div class="mh-card-header"><h2>Occurrences</h2><span class="mh-muted">Change or remove one date of the series.</span></div>
            @if (!d.occurrences.length) { <p class="mh-muted">No occurrences left.</p> }
            @for (o of d.occurrences; track o.id) {
              <div class="mh-card">
                <div class="mh-row mh-between"><strong>{{ o.at }}</strong><span class="mh-muted mh-mono">#{{ o.id }}</span></div>
                <form class="mh-form mh-mt" (submit)="updateOccurrence($event, o.id)">
                  <div class="mh-form-row">
                    <div class="mh-field"><label [for]="'od-' + o.id">Date</label><input class="mh-input" [id]="'od-' + o.id" name="date" type="date" required></div>
                    <div class="mh-field"><label [for]="'ot-' + o.id">Time</label><input class="mh-input" [id]="'ot-' + o.id" name="time" type="time" required></div>
                  </div>
                  <div class="mh-form-actions"><button class="mh-btn mh-btn-sm">Edit this occurrence</button></div>
                </form>
                <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="deleteOccurrence(o.id)">Delete this occurrence</button>
              </div>
            }
          </section>
        }
      } @else if (!loading()) {
        <section class="mh-card">
          @if (backend.token()) { <mh-empty heading="Meeting not loaded" text="Open a meeting from the Meetings page." /><a class="mh-btn mh-btn-secondary" href="#/meetings">Back to meetings</a> }
          @else { <mh-not-connected what="this meeting" /> }
        </section>
      }
    </mh-page>`
})
export class MeetingPage extends PageBase<any> {
  enc = enc;
  get id() { return this.params['meeting_id'] || ''; }
  async fetch() {
    if (!this.backend.token() || !this.id) return null;
    const r: any = await this.backend.call(this.api.meetings.viewMeeting({ meeting_id: this.id }));
    const m = objFrom(r, ['meeting']);
    return {
      row: meetingRow(m), passcode: text(m.passcode), timezone: text(m.timezone, 'UTC'), agenda: text(m.agenda || m.meeting_agenda), tools: tools(m),
      link: text(m.joinURL || m.join_url || m.meeting_link, ''),
      occurrences: listFrom(r, ['occurrences']).map(o => ({ id: first(o, ['occurrence_id', 'id'], ''), at: text(first(o, ['meeting_at', 'start_time'], null)) })),
      attendees: listFrom(r, ['meeting_attendees']).map(a => ({ name: contactName(a), email: text(a.email), role: bool(a.is_host) ? 'Moderator' : 'Participant' }))
    };
  }
  decline() { this.run(() => this.backend.call(this.api.meetings.cancelMeeting({ meeting_id: this.id })), 'Meeting declined.', { confirm: "Decline this meeting? The organizer is told you won't attend." }); }
  async archive() {
    if (await this.run(() => this.backend.call(this.api.meetings.archiveMeeting({ id: num(this.data()?.row.id) || this.data()?.row.id, meeting_id: this.id })), 'Meeting archived.', { confirm: 'Archive this meeting? It moves to the Archived tab.', reload: false })) this.go('#/meetings?tab=archived');
  }
  async remove() {
    if (await this.run(() => this.backend.call(this.api.meetings.deleteMeeting({ meeting_id: this.id })), 'Meeting deleted.', { confirm: `Delete ${this.id} and all its occurrences? This can't be undone.`, reload: false })) this.go('#/meetings');
  }
  updateOccurrence(e: Event, oid: any) {
    const v = this.values(e);
    const t = to12h(v['time']);
    this.run(() => this.backend.call(this.api.meetings.updateOccurrence({ meeting_id: this.id, occurrence_id: num(oid) || oid, meeting_date: toDmy(v['date']), meeting_time: t.time, meeting_meridiem: t.meridiem, timezone: this.data()?.timezone || 'UTC' })), 'Occurrence updated.');
  }
  deleteOccurrence(oid: any) {
    this.run(() => this.backend.call(this.api.meetings.deleteOccurrence({ meeting_id: this.id, occurrence_id: num(oid) || oid })), 'Occurrence deleted.', { confirm: 'Remove this occurrence from the series? The other occurrences stay.' });
  }
}

function defaults(m?: any) {
  const t = new Date(Date.now() + 3600000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = { meeting_name: '', passcode: String(Math.floor(100000 + Math.random() * 900000)), agenda: '', date: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`,
    time: `${pad(t.getHours())}:00`, duration: '60', timezone: browserTz(), options: ['ALLOW_GUEST', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'] as string[],
    presentation_mode: true, share_audio: true, share_video: true };
  if (!m) return { ...d, ...recurrenceValues({}) };
  const on = (k: string) => { const v = setting(m, k); return v === undefined || bool(v); };
  const [date = d.date, time = d.time] = String(m.start_time || '').split(' ');
  return { ...d, meeting_name: text(m.topic || m.meeting_name, ''), passcode: text(m.passcode, ''), agenda: text(m.agenda, ''), timezone: text(m.timezone, d.timezone),
    date, time: time.slice(0, 5), duration: String(minutesOf(m) || 60),
    options: ['ALLOW_GUEST', 'ENABLE_LOBBY', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'].filter(k => bool(setting(m, k))),
    presentation_mode: on('PRESENTATION_MODE'), share_audio: on('SHARE_AUDIO'), share_video: on('SHARE_VIDEO'), ...recurrenceValues(m) };
}

function scheduleBody(f: Record<string, any>) {
  const t = to12h(f['time']), minutes = Math.max(15, num(f['duration'], 60));
  const body: Record<string, any> = {
    meeting_name: String(f['meeting_name'] || '').trim(), passcode: String(f['passcode'] || '').trim(), agenda: f['agenda'] || '', meeting_date: toDmy(f['date']), meeting_time: t.time, meeting_meridiem: t.meridiem,
    duration_hr: Math.floor(minutes / 60), duration_min: minutes % 60, timezone: f['timezone'] || 'UTC', attend: arr(f['attend']).map(Number).filter(Boolean), hostusers: arr(f['hostusers']).map(Number).filter(Boolean),
    options: arr(f['options']), presentation_mode: bool(f['presentation_mode']) ? 1 : 0, share_audio: bool(f['share_audio']) ? 1 : 0, share_video: bool(f['share_video']) ? 1 : 0,
    send_calendar_invite: bool(f['send_calendar_invite']) ? 1 : 0, is_show_portal: 1
  };
  if (f['default_recording_storage']) body['default_recording_storage'] = f['default_recording_storage'];
  // The API treats the presence of is_recurring as "recurring", so it is only sent for a series.
  if (f['recurring_type'] && f['recurring_type'] !== 'none') {
    Object.assign(body, { is_recurring: 1, recurring_type: f['recurring_type'], repeat_interval: Math.max(1, num(f['repeat_interval'], 1)) });
    if (f['recurring_type'] === 'weekly') body['weeklyWeekDays'] = arr(f['weekdays']).map(Number);
    if (f['recurring_type'] === 'monthly') Object.assign(body, { monthlyBy: 'BYMONTHDAY', monthlyByDay: num(String(f['date'] || '').split('-')[2], 1) });
    if (f['end_by'] === 'count') Object.assign(body, { endBy: 'END_TIMES', end_times: Math.max(1, num(f['end_times'], 1)) });
    else Object.assign(body, { endBy: 'END_DATETIME', end_date_time: f['end_date'] || f['date'] });
  }
  return body;
}

@Component({
  selector: 'app-schedule',
  imports: [SHARED],
  template: `
    <mh-page title="Schedule" subtitle="Create a meeting now, or schedule one for later." [error]="error()"
      [methods]="['utility.getTimezones', 'contacts.listContacts', 'meetings.scheduleMeeting', 'meetings.editMeeting', 'meetings.viewMeeting']">
      @if (created(); as c) {
        <section class="mh-card">
          <div class="mh-alert mh-alert-success"><strong>{{ editId ? 'Meeting saved' : 'Meeting scheduled' }}</strong>Share the link or choose how to join.</div>
          <dl class="mh-kv">
            <dt>Meeting name</dt><dd>{{ c.name }}</dd>
            <dt>Meeting ID</dt><dd class="mh-mono">{{ c.meetingId }} <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="c.meetingId">Copy</button></dd>
            <dt>Passcode</dt><dd class="mh-mono">{{ c.passcode }}</dd>
            <dt>Join link</dt><dd>@if (c.joinUrl) {<a [href]="c.joinUrl" target="_blank" rel="noopener">{{ c.joinUrl }}</a> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" [attr.data-mh-copy]="c.joinUrl">Copy</button>} @else {—}</dd>
          </dl>
          <div class="mh-form-actions mh-mt"><a class="mh-btn mh-btn-secondary" [href]="'#/meeting?meeting_id=' + enc(c.meetingId)">View meeting</a><a class="mh-btn" [href]="'#/join?meeting_id=' + enc(c.meetingId)">Choose how to join</a></div>
        </section>
      }
      @if (data(); as d) {
        @if (editId) { <div class="mh-alert mh-alert-info" role="status">Editing meeting <span class="mh-mono">{{ editId }}</span>. Saving updates it for everyone invited.</div> }
        <div class="mh-schedule-layout">
          <form class="mh-form mh-schedule-main" (submit)="save($event)">
            <fieldset class="mh-section">
              <legend class="mh-section-title"><span class="mh-step">1</span>Basics</legend>
              <div class="mh-form-row">
                <div class="mh-field"><label for="f-name">Meeting name</label><input class="mh-input" id="f-name" name="meeting_name" required placeholder="Weekly sync" [value]="d.values.meeting_name" [attr.aria-invalid]="fieldError('meeting_name') ? true : null">@if (fieldError('meeting_name')) {<span class="mh-error-text">{{ fieldError('meeting_name') }}</span>}</div>
                <div class="mh-field"><label for="f-pass">Passcode</label><input class="mh-input" id="f-pass" name="passcode" required minlength="6" [value]="d.values.passcode" [attr.aria-invalid]="fieldError('passcode') ? true : null">@if (fieldError('passcode')) {<span class="mh-error-text">{{ fieldError('passcode') }}</span>}</div>
              </div>
              <div class="mh-field"><label for="f-agenda">Agenda</label><textarea class="mh-textarea" id="f-agenda" name="agenda" rows="2" [value]="d.values.agenda"></textarea></div>
            </fieldset>
            <fieldset class="mh-section">
              <legend class="mh-section-title"><span class="mh-step">2</span>When</legend>
              <div class="mh-form-row">
                <div class="mh-field"><label for="f-date">Date</label><input class="mh-input" id="f-date" name="date" type="date" required [value]="d.values.date"></div>
                <div class="mh-field"><label for="f-time">Time</label><input class="mh-input" id="f-time" name="time" type="time" required [value]="d.values.time"></div>
                <div class="mh-field"><label for="f-dur">Duration</label><select class="mh-select" id="f-dur" name="duration">
                  @for (x of durations; track x[0]) { <option [value]="x[0]" [selected]="x[0] === d.values.duration">{{ x[1] }}</option> }</select></div>
                <div class="mh-field"><label for="f-tz">Time zone</label><select class="mh-select" id="f-tz" name="timezone">
                  @for (z of d.tz; track z) { <option [selected]="z === d.values.timezone">{{ z }}</option> }</select></div>
              </div>
              <fieldset class="mh-fieldset"><legend>Repeat</legend>
                <div class="mh-form-row">
                  <div class="mh-field"><label for="f-rep">Repeats</label><select class="mh-select" id="f-rep" name="recurring_type" (change)="rec.set($any($event.target).value)">
                    @for (r of repeats; track r[0]) { <option [value]="r[0]" [selected]="r[0] === rec()">{{ r[1] }}</option> }</select></div>
                  @if (rec() !== 'none') {
                    <div class="mh-field"><label for="f-int">Every</label><input class="mh-input" id="f-int" name="repeat_interval" type="number" min="1" max="15" [value]="d.values.repeat_interval"></div>
                    <div class="mh-field"><label for="f-endby">Ends</label><select class="mh-select" id="f-endby" name="end_by" (change)="endBy.set($any($event.target).value)"><option value="date" [selected]="endBy() === 'date'">On a date</option><option value="count" [selected]="endBy() === 'count'">After a number of times</option></select></div>
                    @if (endBy() === 'date') { <div class="mh-field"><label for="f-end">End date</label><input class="mh-input" id="f-end" name="end_date" type="date" [value]="d.values.end_date"></div> }
                    @else { <div class="mh-field"><label for="f-times">Times</label><input class="mh-input" id="f-times" name="end_times" type="number" min="1" max="60" [value]="d.values.end_times"></div> }
                  }
                </div>
                @if (rec() === 'weekly') { <div class="mh-checks mh-mt">@for (w of weekdays; track $index) {<label class="mh-check"><input type="checkbox" name="weekdays" [value]="$index + 1" [checked]="d.values.weekdays.includes('' + ($index + 1))"> {{ w }}</label>}</div> }
                <p class="mh-hint mh-mt">Weekdays apply to weekly meetings. Monthly meetings repeat on the same day of the month.</p>
              </fieldset>
            </fieldset>
            <fieldset class="mh-section">
              <legend class="mh-section-title"><span class="mh-step">3</span>People</legend>
              @if (!d.contacts.length) { <p class="mh-hint">{{ backend.token() ? 'No contacts yet. Add some on the Contacts page.' : 'Contacts load once you are connected.' }}</p> } @else {
                <div class="mh-form-row">
                  <div class="mh-field"><label for="f-attend">Participants</label><select class="mh-select" id="f-attend" name="attend" multiple size="6">@for (c of d.contacts; track c.id) {<option [value]="c.id">{{ c.label }}</option>}</select></div>
                  <div class="mh-field"><label for="f-hostusers">Moderators</label><select class="mh-select" id="f-hostusers" name="hostusers" multiple size="6">@for (c of d.contacts; track c.id) {<option [value]="c.id">{{ c.label }}</option>}</select></div>
                </div>
                <p class="mh-hint">Hold Ctrl or Cmd to pick several.</p>
              }
            </fieldset>
            <fieldset class="mh-section">
              <legend class="mh-section-title"><span class="mh-step">4</span>Meeting tools</legend>
              <div class="mh-tools">
                @for (t of toolCards; track t[2]) {
                  <label class="mh-tool"><span [class]="'mh-tool-mark' + (t[1] ? ' mh-tool-mark-' + t[1] : '')">{{ t[0] }}</span><span>{{ t[2] }}</span><input type="checkbox" [name]="t[3]" [value]="t[4]" [checked]="toolOn(d.values, t)"></label>
                }
              </div>
              <div class="mh-checks">
                @for (o of meetingOptions; track o[0]) { <label class="mh-check"><input type="checkbox" name="options" [value]="o[0]" [checked]="d.values.options.includes(o[0])"> {{ o[1] }}</label> }
                <label class="mh-check"><input type="checkbox" name="send_calendar_invite" value="1" checked> Send calendar invite</label>
              </div>
              <div class="mh-field"><label for="f-storage">Recording storage</label><select class="mh-select" id="f-storage" name="default_recording_storage">
                <option value="">Account default</option><option value="Local">Meet Hour cloud</option><option value="Dropbox">Dropbox</option><option value="OneDrive">OneDrive</option><option value="Custom">Custom storage</option></select></div>
              <p class="mh-hint">Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video in the meeting.</p>
            </fieldset>
            <div class="mh-form-actions"><a class="mh-btn mh-btn-secondary" href="#/meetings">Cancel</a><button type="submit" class="mh-btn" [disabled]="!backend.token()">{{ editId ? 'Save meeting' : 'Schedule a meeting' }}</button></div>
          </form>
        </div>
      }
    </mh-page>`
})
export class SchedulePage extends PageBase<any> {
  enc = enc;
  rec = signal('none');
  endBy = signal('date');
  created = signal<null | { name: string; meetingId: string; passcode: string; joinUrl: string }>(null);
  weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  repeats = [['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
  durations = [['15', '15 min'], ['30', '30 min'], ['45', '45 min'], ['60', '1 h'], ['90', '1 h 30 min'], ['120', '2 h'], ['180', '3 h']];
  meetingOptions = [['ALLOW_GUEST', 'Guest join'], ['ENABLE_LOBBY', 'Lobby'], ['JOIN_ANYTIME', 'Join anytime']];
  // [mark, tone, label, field name, value]; Whiteboard and LivePad go in options[], the others are 1/0 fields.
  toolCards = [['W', '', 'Whiteboard', 'options', 'WHITE_BOARD'], ['L', 'warning', 'LivePad', 'options', 'LIVEPAD'], ['P', 'success', 'Presentation mode', 'presentation_mode', '1'],
    ['A', 'violet', 'Share audio', 'share_audio', '1'], ['V', '', 'Share video', 'share_video', '1']];
  toolOn(v: any, t: string[]) { return t[3] === 'options' ? v.options.includes(t[4]) : Boolean(v[t[3]]); }
  get editId() { return this.params['meeting_id'] || ''; }
  async fetch() {
    if (!this.backend.token()) return { tz: timezones(null), contacts: [], values: defaults() };
    const [tz, cs, view] = await Promise.all([settled(this.backend.call(this.api.utility.getTimezones())), settled(this.backend.call(this.api.contacts.listContacts({ limit: 100, page: 1, exclude_hosts: 0 }))),
      this.editId ? settled(this.backend.call(this.api.meetings.viewMeeting({ meeting_id: this.editId }))) : Promise.resolve({ data: undefined, error: undefined })]);
    if (view.error) this.error.set(view.error);
    const values = defaults(view.data ? objFrom(view.data, ['meeting']) : undefined);
    // Editing a series starts from its saved recurrence.
    this.rec.set(values.recurring_type);
    this.endBy.set(values.end_by);
    const zones = timezones(tz.data);
    return { tz: zones.includes(values.timezone) ? zones : [values.timezone, ...zones], values,
      contacts: listFrom(cs.data, ['contacts']).map(c => ({ id: c.id, label: contactName(c) + (c.email ? ` · ${c.email}` : '') })) };
  }
  async save(e: Event) {
    const f = this.values(e);
    const body = scheduleBody(f);
    if (this.editId) body['meeting_id'] = this.editId;
    await this.run(async () => {
      const r: any = await this.backend.call(this.editId ? this.api.meetings.editMeeting(body as any) : this.api.meetings.scheduleMeeting(body as any));
      const m = objFrom(r, ['meeting', 'data']);
      this.created.set({ name: text(m.topic || m.meeting_name || body['meeting_name']), meetingId: text(m.meeting_id || this.editId), passcode: text(m.passcode || m.pcode || body['passcode']), joinUrl: text(m.joinURL || m.join_url || m.meeting_link, '') });
      window.scrollTo(0, 0);
    }, this.editId ? 'Meeting saved.' : 'Meeting scheduled.', { reload: false });
  }
}

type JoinAs = 'moderator' | 'participant' | 'guest';

@Component({
  selector: 'app-join',
  imports: [SHARED, MeetHourMeeting],
  template: `
    <mh-page title="Join" subtitle="Choose a meeting and how you want to join." [error]="error()" [methods]="['meetings.viewMeeting', 'meetings.generateJwt', '<meet-hour-meeting>']">
      @if (conference(); as c) {
        <div class="mh-join-layout">
          <section class="mh-card mh-join-side">
            <div class="mh-meeting-summary">
              <span class="mh-eyebrow">Meeting</span>
              <strong>{{ data()?.meeting?.topic || c.roomName }}</strong>
              @if (summary()) { <span class="mh-muted">{{ summary() }}</span> }
              <button type="button" class="mh-link-btn" style="align-self:flex-start;padding:0;font-size:inherit" (click)="conference.set(null)">Join another meeting</button>
            </div>
            <p class="mh-muted">Joined as <strong>{{ labels[c.as] }}</strong>.</p>
          </section>
          <section class="mh-stage" aria-label="Conference">
            <meet-hour-meeting class="mh-conference" style="display:block" [apiKey]="data()?.apiKey" [roomName]="c.roomName" [jwt]="c.jwt || undefined" [pcode]="c.pcode || undefined"
              [userInfo]="c.name ? { displayName: c.name } : undefined" width="100%" height="100%" (readyToClose)="conference.set(null)" />
          </section>
        </div>
      } @else {
        <div class="mh-join-layout">
          <form class="mh-card mh-form mh-join-side" (submit)="join($event)">
            @if (data()?.meeting; as m) {
              <div class="mh-meeting-summary">
                <span class="mh-eyebrow">Meeting</span>
                <strong>{{ m.topic }}</strong>
                <span class="mh-muted">{{ summary() }}{{ m.timezone ? ' · ' + m.timezone : '' }}</span>
              </div>
            }
            <div class="mh-field"><label for="j-id">Meeting ID</label><input class="mh-input mh-mono" id="j-id" name="meeting_id" required [value]="meetingId" placeholder="MH1234567890"></div>
            <h2>Join as</h2>
            <div class="mh-people" role="radiogroup" aria-label="Join as">
              @for (p of people(); track p[0]) {
                <label class="mh-person"><input type="radio" name="as" [value]="p[0]" [checked]="p[0] === 'moderator'"><span [class]="'mh-avatar' + (p[1] ? ' mh-avatar-' + p[1] : '')" aria-hidden="true">{{ p[2] }}</span><span class="mh-person-text"><span class="mh-person-name">{{ p[3] }}</span><span class="mh-person-role">{{ p[4] }}</span></span></label>
              }
            </div>
            <div class="mh-field"><label for="j-contact">Participant</label>
              <select class="mh-select" id="j-contact" name="contact_id"><option value="">Choose an invitee</option>@for (a of data()?.attendees || []; track $index) {<option [value]="a.id">{{ a.name }}</option>}</select>
              <span class="mh-hint">{{ data()?.meeting ? 'Invitees of this meeting.' : 'Press Load meeting to list invitees.' }}</span>
            </div>
            <div class="mh-field"><label for="j-name">Your name (guest)</label><input class="mh-input" id="j-name" name="name" placeholder="Guest"></div>
            <div class="mh-form-actions">
              <button type="submit" class="mh-btn mh-btn-secondary" name="load" value="1" formnovalidate [disabled]="!backend.token()">Load meeting</button>
              <button type="submit" class="mh-btn mh-btn-lg">Join</button>
            </div>
            @if (data() && !data()!.apiKey) { <p class="mh-hint">Set <code>MEETHOUR_API_KEY</code> in the Node.js example to load the conference.</p> }
          </form>
          <section class="mh-stage" aria-label="Conference">
            <div class="mh-stage-empty">
              <span class="mh-stage-icon"><i class="mh-ico mh-ico-join" aria-hidden="true"></i></span>
              <strong>Your meeting opens here</strong>
              <p>Pick who you join as, then Join. The conference loads in this panel.</p>
              <span class="mh-stage-note">Embedded with the Meet Hour web SDK</span>
            </div>
          </section>
        </div>
      }
    </mh-page>`
})
export class JoinPage extends PageBase<{ apiKey: string; meeting: Row | null; attendees: { id: string; name: string }[] }> {
  labels: Record<JoinAs, string> = { moderator: 'moderator (JWT)', participant: 'participant (contact JWT)', guest: 'guest (no JWT)' };
  conference = signal<null | { roomName: string; jwt: string; pcode: string; name: string; as: JoinAs }>(null);
  get meetingId() { return this.params['meeting_id'] || ''; }
  summary() {
    const m = this.data()?.meeting;
    return m ? [m.when.day, m.when.time, m.duration, m.meetingId].filter(Boolean).join(' · ') : '';
  }
  people(): [JoinAs, string, string, string, string][] {
    const you = this.backend.user().email;
    return [['moderator', '', initials(you || 'You'), you ? `You (${you})` : 'You', 'Moderator · JWT from meetings.generateJwt'],
      ['participant', 'success', 'P', 'Participant', 'An invitee · contact JWT'], ['guest', 'warning', 'G', 'Guest', 'No JWT · name below or asked in the meeting']];
  }
  async fetch() {
    const cfg = await this.backend.loadConfig().catch(() => null);
    const out = { apiKey: cfg?.api_key || '', meeting: null as Row | null, attendees: [] as { id: string; name: string }[] };
    if (!this.backend.token() || !this.meetingId) return out;
    const r: any = await this.backend.call(this.api.meetings.viewMeeting({ meeting_id: this.meetingId }));
    out.meeting = meetingRow(objFrom(r, ['meeting']));
    out.attendees = listFrom(r, ['meeting_attendees']).map(a => ({ id: String(first(a, ['contact_id', 'id'], '')), name: contactName(a) }));
    return out;
  }
  join(e: Event) {
    const f = this.values(e);
    const id = String(f['meeting_id'] || '').trim();
    if (f['load']) { this.go(`#/join?meeting_id=${enc(id)}`); return; }
    this.run(async () => {
      const as = (f['as'] || 'guest') as JoinAs;
      if (!this.data()?.apiKey) throw new Error('Set MEETHOUR_API_KEY in the Node.js example to load the conference script.');
      const conf = { roomName: id, pcode: this.data()?.meeting?.pcode || '', name: f['name'] || '', as, jwt: '' };
      if (as !== 'guest') {
        if (!this.backend.token()) throw new Error('Joining with a token needs a connection. Join as a guest, or connect in Settings.');
        const body: Record<string, any> = { meeting_id: id };
        if (as === 'participant' && f['contact_id']) body['contact_id'] = num(f['contact_id']) || f['contact_id'];
        const r: any = await this.backend.call(this.api.meetings.generateJwt(body as any));
        conf.jwt = first(r, ['jwt'], first(r.data || {}, ['jwt'], ''));
      }
      this.conference.set(conf);
    }, undefined, { reload: false });
  }
}
