import { Component } from '@angular/core';

import { PageBase, SHARED, settled } from '../ui';
import { first, listFrom, num, objFrom, planMessage, text } from '../util';

const none = () => Promise.resolve({ data: undefined, error: undefined });

@Component({
  selector: 'app-recordings',
  imports: [SHARED],
  template: `
    <mh-page title="Recordings" subtitle="Cloud recordings of your meetings." [error]="error()" [notice]="notice()"
      [methods]="['recordings.listRecordings', 'recordings.getRecording', 'recordings.deleteRecording', 'storage.saveDefaultStorage']">
      <section class="mh-card">
        <div class="mh-card-header"><h2>Default storage</h2><span class="mh-muted">Where new recordings are saved.</span></div>
        <form class="mh-row" (submit)="saveStorage($event)">
          <label for="r-storage" class="mh-sr-only">Default storage</label>
          <select class="mh-select" id="r-storage" name="default_recording_storage"><option value="Local">Meet Hour cloud</option><option value="Dropbox">Dropbox</option><option value="OneDrive">OneDrive</option><option value="Custom">Custom storage</option></select>
          <button class="mh-btn mh-btn-secondary" [disabled]="!backend.token()">Save</button>
        </form>
      </section>
      @if (data()?.playing; as p) {
        <section class="mh-card">
          <div class="mh-card-header"><h2>{{ p.name }}</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/recordings">Close</a></div>
          @if (p.url) {
            <video controls preload="metadata" style="width:100%;max-height:60vh;border-radius:12px;background:#000" [src]="p.url"></video>
            <div class="mh-form-actions mh-mt"><a class="mh-btn" [href]="p.download || p.url" download target="_blank" rel="noopener">Download</a></div>
          } @else { <p class="mh-muted">This recording has no playable URL yet.</p> }
        </section>
      }
      <section class="mh-card">
        @if (!backend.token()) { <mh-not-connected what="your recordings" /> }
        @else if (!data()?.rows?.length) { <mh-empty heading="No recordings yet" text="Record a meeting and it appears here." /> }
        @else {
          <div class="mh-table-wrap"><table class="mh-table">
            <thead><tr><th>Meeting</th><th>Date</th><th>Size</th><th>Duration</th><th>Storage</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>@for (r of data()!.rows; track r.id) {
              <tr><td><strong>{{ r.name }}</strong><br><span class="mh-muted mh-mono">{{ r.meetingId }}</span></td><td>{{ r.date }}</td><td>{{ r.size }}</td><td>{{ r.duration }}</td><td><span class="mh-badge mh-badge-muted">{{ r.storage }}</span></td>
                <td class="mh-actions"><a class="mh-btn mh-btn-sm" [href]="'#/recordings?recording_id=' + r.id">Play</a>
                  @if (r.url) {<a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="r.url" download target="_blank" rel="noopener">Download</a>}
                  <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="remove(r)">Delete</button></td></tr>
            }</tbody>
          </table></div>
          <mh-pager base="#/recordings" [page]="page" [total]="data()!.rows.length >= 20 ? page + 1 : page" />
        }
      </section>
    </mh-page>`
})
export class RecordingsPage extends PageBase<any> {
  get page() { return Math.max(1, num(this.params['page'], 1)); }
  async fetch() {
    if (!this.backend.token()) return null;
    const id = this.params['recording_id'];
    const [list, one] = await Promise.all([settled(this.backend.call(this.api.recordings.listRecordings({ limit: 20, page: this.page, filter_by: 'Local' }))),
      id ? settled(this.backend.call(this.api.recordings.getRecording({ recording_id: num(id) || id }))) : none()]);
    const err = list.error || one.error;
    if (err) this.error.set(err);
    const seen = new Set();
    const rows: any[] = [];
    ['meethour_recordings', 'dropbox_recordings', 'onedrive_recordings', 'custom_recordings', 'recordings'].forEach(k => listFrom(list.data, [k]).forEach(x => {
      const rid = first(x, ['recording_id', 'id'], '');
      if (seen.has(rid)) return;
      seen.add(rid);
      rows.push({ id: rid, name: text(first(x, ['recording_name', 'topic', 'meeting_name'], null)), meetingId: text(x.meeting_id, ''), date: text(first(x, ['recording_date', 'created_at'], null)),
        size: text(first(x, ['recording_size', 'size'], null)), duration: text(first(x, ['duration', 'recording_duration'], null)), storage: text(x.recording_type || x.storage, k.replace('_recordings', '')),
        url: first(x, ['recording_path', 'video_share_url', 'download_url'], '') });
    }));
    const rec = one.data ? objFrom(one.data, ['recording', 'data']) : null;
    return { rows, playing: rec ? { name: text(rec.recording_name, `Recording ${id}`), url: first(rec, ['recording_path', 'video_share_url', 'download_url', 'url'], ''), download: first(rec, ['download_url', 'recording_path'], '') } : null };
  }
  saveStorage(e: Event) { const v = this.values(e); this.run(() => this.backend.call(this.api.storage.saveDefaultStorage({ default_recording_storage: v['default_recording_storage'] })), `New recordings go to ${v['default_recording_storage']}.`); }
  remove(r: any) { this.run(() => this.backend.call(this.api.recordings.deleteRecording({ recording_id: num(r.id) || r.id })), 'Recording deleted.', { confirm: `Delete the recording "${r.name}"? This cannot be undone.` }); }
}

@Component({
  selector: 'app-transcriptions',
  imports: [SHARED],
  template: `
    <mh-page title="Transcriptions" subtitle="Meeting transcripts and your transcription quota." [error]="error()"
      [methods]="['recordings.getTranscriptionQuota', 'recordings.listTranscriptions', 'recordings.viewTranscription']">
      @if (data(); as d) {
        <div class="mh-grid mh-grid-3 mh-mb">@for (s of d.quota; track s[0]) {<div class="mh-card mh-stat"><span class="mh-stat-label">{{ s[0] }}</span><span class="mh-stat-value">{{ s[1] }}</span></div>}</div>
        @if (d.transcript) {
          <section class="mh-card">
            <div class="mh-card-header"><h2>Transcript #{{ params['transcription_id'] }}</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/transcriptions">Close</a></div>
            @for (l of d.transcript; track $index) { <p>@if (l.at) {<span class="mh-muted mh-mono">{{ l.at }} </span>}@if (l.who) {<strong>{{ l.who }}: </strong>}{{ l.text }}</p> }
          </section>
        }
      }
      <section class="mh-card">
        @if (!backend.token()) { <mh-not-connected what="your transcriptions" /> }
        @else if (!data()?.rows?.length) { <mh-empty heading="No transcripts yet" text="Turn on transcription in a meeting to get one." /> }
        @else {
          <div class="mh-table-wrap"><table class="mh-table">
            <thead><tr><th>Meeting</th><th>Date</th><th>Language</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>@for (t of data()!.rows; track $index) {<tr><td>{{ t.meeting }}</td><td>{{ t.date }}</td><td>{{ t.language }}</td><td class="mh-actions"><a class="mh-btn mh-btn-sm" [href]="'#/transcriptions?transcription_id=' + t.id">View</a></td></tr>}</tbody>
          </table></div>
        }
      </section>
    </mh-page>`
})
export class TranscriptionsPage extends PageBase<any> {
  async fetch() {
    if (!this.backend.token()) return null;
    const id = this.params['transcription_id'];
    const [quota, list, one] = await Promise.all([settled(this.backend.call(this.api.recordings.getTranscriptionQuota())), settled(this.backend.call(this.api.recordings.listTranscriptions({ limit: 20, page: 1 }))),
      id ? settled(this.backend.call(this.api.recordings.viewTranscription({ transcription_id: num(id) || id }))) : none()]);
    const err = quota.error || list.error || one.error;
    if (err) this.error.set(err);
    const q = objFrom(quota.data, ['quota', 'data']);
    let transcript = null;
    if (one.data) {
      const t = objFrom(one.data, ['transcription', 'data']);
      const lines = listFrom(t, ['transcript', 'segments', 'lines']);
      transcript = lines.length ? lines.map(x => ({ who: text(first(x, ['speaker', 'name', 'participant'], null), ''), at: text(first(x, ['time', 'start', 'timestamp'], null), ''), text: text(first(x, ['text', 'content'], null), '') }))
        : [{ who: '', at: '', text: text(first(t, ['transcript', 'text', 'content'], null), 'No transcript text.') }];
    }
    return {
      quota: [['Used', text(first(q, ['used_min', 'used_minutes', 'used'], null), '0')], ['Quota', text(first(q, ['max_transcription_min', 'total_minutes', 'total'], null))], ['Remaining', text(first(q, ['remaining_min', 'remaining_minutes', 'remaining'], null))]],
      rows: listFrom(list.data, ['transcriptions']).map(t => ({ id: first(t, ['transcription_id', 'id'], ''), meeting: text(first(t, ['topic', 'meeting_name', 'meeting_id'], null)), date: text(first(t, ['created_at', 'date'], null)), language: text(t.language) })),
      transcript
    };
  }
}

@Component({
  selector: 'app-analytics',
  imports: [SHARED],
  template: `
    <mh-page title="Analytics" subtitle="How your meetings are used." [error]="error()"
      [methods]="['analytics.usageAnalytics', 'analytics.listAnalytics', 'analytics.meetingAnalytics', 'analytics.meetingAnalyticsV13', 'analytics.meetingFeedback']">
      @for (m of data()?.plans || []; track m) { <div class="mh-alert mh-alert-warning" role="status"><strong>Not in your plan</strong>{{ m }} <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div> }
      <section class="mh-card">
        <form class="mh-row" (submit)="range($event)">
          <label for="a-from">From</label><input class="mh-input" id="a-from" name="from" type="date" [value]="from">
          <label for="a-to">To</label><input class="mh-input" id="a-to" name="to" type="date" [value]="to">
          <button class="mh-btn mh-btn-secondary">Apply</button>
        </form>
      </section>
      @if (data(); as d) {
        <div class="mh-grid mh-grid-3 mh-mb">@for (s of d.stats; track s[0]) {<div class="mh-card mh-stat"><span class="mh-stat-label">{{ s[0] }}</span><span class="mh-stat-value">{{ s[1] }}</span></div>}</div>
        @if (d.detail) {
          <section class="mh-card">
            <div class="mh-card-header"><h2>Meeting {{ params['meeting_id'] }}</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/analytics?from=' + from + '&to=' + to">Close</a></div>
            <div class="mh-grid mh-grid-2">
              <div><h3>meetingAnalytics (v1.2)</h3><pre class="mh-code">{{ json(d.detail.v12) }}</pre></div>
              <div><h3>meetingAnalyticsV13 (v1.3)</h3><pre class="mh-code">{{ json(d.detail.v13) }}</pre></div>
            </div>
          </section>
        }
      }
      <section class="mh-card">
        <div class="mh-card-header"><h2>Per meeting</h2></div>
        @if (!backend.token()) { <mh-not-connected what="analytics" /> }
        @else if (!data()?.rows?.length) { <mh-empty heading="No meeting analytics yet" /> }
        @else {
          <div class="mh-table-wrap"><table class="mh-table">
            <thead><tr><th>Meeting</th><th>Date</th><th>Participants</th><th>Duration</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>@for (r of data()!.rows; track $index) {
              <tr><td><strong>{{ r.topic }}</strong><br><span class="mh-muted mh-mono">{{ r.meetingId }}</span></td><td>{{ r.date }}</td><td>{{ r.participants }}</td><td>{{ r.minutes }}</td>
                <td class="mh-actions">@if (r.meetingId) {<a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/analytics?from=' + from + '&to=' + to + '&meeting_id=' + enc(r.meetingId)">Details</a>}</td></tr>
            }</tbody>
          </table></div>
        }
      </section>
      <section class="mh-card">
        <div class="mh-card-header"><h2>Feedback</h2></div>
        @if (!data()?.feedback?.length) { <p class="mh-muted">No ratings in this period.</p> } @else {
          <div class="mh-table-wrap"><table class="mh-table">
            <thead><tr><th>Meeting</th><th>Rating</th><th>Comment</th><th>From</th></tr></thead>
            <tbody>@for (f of data()!.feedback; track $index) {<tr><td>{{ f.meeting }}</td><td><span class="mh-badge">{{ f.rating }}</span></td><td>{{ f.comment }}</td><td>{{ f.who }}</td></tr>}</tbody>
          </table></div>
        }
      </section>
    </mh-page>`
})
export class AnalyticsPage extends PageBase<any> {
  enc = encodeURIComponent;
  get from() { return this.params['from'] || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10); }
  get to() { return this.params['to'] || new Date().toISOString().slice(0, 10); }
  async fetch() {
    if (!this.backend.token()) return null;
    const mid = this.params['meeting_id'];
    const a = this.api.analytics;
    const [usage, list, feedback, v12, v13] = await Promise.all([
      settled(this.backend.call(a.usageAnalytics({ from_date: this.from, to_date: this.to }))), settled(this.backend.call(a.listAnalytics({ limit: 20, page: 1 }))),
      settled(this.backend.call(a.meetingFeedback({ from_date: this.from, to_date: this.to, limit: 20, page: 1 }))),
      mid ? settled(this.backend.call(a.meetingAnalytics({ meeting_id: mid }))) : none(), mid ? settled(this.backend.call(a.meetingAnalyticsV13({ meeting_id: mid }))) : none()
    ]);
    // Usage analytics and feedback need a higher plan: show the API's message as a notice, not an error.
    const err = [usage.error, list.error, feedback.error].find(e => e && !planMessage(e));
    if (err) this.error.set(err);
    const u = objFrom(usage.data, ['usage', 'data']);
    return {
      plans: [usage.error, feedback.error].filter(e => planMessage(e)).map(e => e!.message),
      stats: [['Meetings', num(first(u, ['total_meetings', 'meetings', 'meetings_count'], 0))], ['Minutes', num(first(u, ['total_minutes', 'minutes', 'meeting_minutes'], 0))], ['Participants', num(first(u, ['total_participants', 'participants', 'participants_count'], 0))]],
      rows: listFrom(list.data, ['meeting_analytics', 'analytics', 'meetings']).map(x => ({ meetingId: text(x.meeting_id, ''), topic: text(first(x, ['topic', 'meeting_name'], null)), date: text(first(x, ['meeting_date', 'start_time', 'date'], null)),
        participants: text(first(x, ['participants', 'participants_count', 'total_participants'], null)), minutes: text(first(x, ['duration', 'minutes'], null)) })),
      feedback: listFrom(feedback.data, ['feedback', 'ratings']).map(f => ({ meeting: text(first(f, ['topic', 'meeting_id'], null)), rating: text(f.rating), comment: text(first(f, ['comment', 'comments'], null)), who: text(first(f, ['name', 'participant', 'email'], null)) })),
      detail: mid ? { v12: v12.data || v12.error, v13: v13.data || v13.error } : null
    };
  }
  range(e: Event) { const v = this.values(e); this.go(`#/analytics?from=${v['from']}&to=${v['to']}`); }
}
