import { MeetHourMeeting } from 'meet-hour-react-web-sdk';
import { useEffect, useState } from 'react';

import { client, loadConfig } from '../backend';
import { Copy, Empty, Form, Kv, Loading, NotConnected, Page, Pager, Tabs, fieldError, settled, useAction, useLoad, useSession } from '../ui';
import { TOOL_KEYS, arr, bool, browserTz, contactName, first, initials, listFrom, meetingRow, minutesOf, num, objFrom, recurrenceValues, setting, text, timezones, to12h, toDmy, yesNo } from '../util';

const LISTS: Record<string, 'upcomingMeetings' | 'completedMeetings' | 'missedMeetings' | 'archivedMeetings'> = {
  upcoming: 'upcomingMeetings', completed: 'completedMeetings', missed: 'missedMeetings', archived: 'archivedMeetings'
};

export function Meetings({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const tab = LISTS[params.tab] ? params.tab : 'upcoming';
  const page = Math.max(1, num(params.page, 1));
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token) return { rows: [], total: 1 };
    const r = await client.meetings[LISTS[tab]]({ limit: 10, page });
    return { rows: listFrom(r, ['meetings', 'archived_meetings']).map(meetingRow), total: Math.max(1, num(first(r, ['total_pages'], first(r.data || {}, ['total_pages'], 1)), 1)) };
  }, [s.token, tab, page]);
  const act = useAction(reload);
  return (
    <Page title="Meetings" subtitle="Upcoming, past, missed and archived meetings." headerLink={['#/schedule', 'Schedule a meeting', 'plus']}
      methods={['meetings.upcomingMeetings', 'meetings.completedMeetings', 'meetings.missedMeetings', 'meetings.archivedMeetings', 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)']}
      errors={[act.error, error]} notice={act.notice}>
      <section className="mh-card">
        <Tabs current={tab} items={[['upcoming', 'Upcoming', '#/meetings?tab=upcoming'], ['completed', 'Completed', '#/meetings?tab=completed'], ['missed', 'Missed', '#/meetings?tab=missed'], ['archived', 'Archived', '#/meetings?tab=archived']]} />
        {!s.token ? <NotConnected what="your meetings" /> : loading ? <Loading /> : !data?.rows.length ? <Empty heading={`No ${tab} meetings`} text={tab === 'upcoming' ? 'Schedule one to see it here.' : ''} /> : (
          <>
            <div className="mh-list-toolbar"><span className="mh-muted" style={{ fontSize: '.8125rem' }}>Times in each meeting's time zone</span></div>
            <div className="mh-meetings">
              <div className="mh-meeting-head"><span>When</span><span>Meeting</span><span>Your role</span><span>Actions</span></div>
              {data.rows.map(m => {
                const id = encodeURIComponent(m.meetingId);
                return (
                  <div className="mh-meeting-row" key={m.meetingId || m.id}>
                    <div className="mh-when"><span className="mh-when-day">{m.when.day}</span><span className="mh-when-time">{[m.when.time, m.duration].filter(Boolean).join(' · ')}</span></div>
                    <div className="mh-meeting-main">
                      <span className="mh-meeting-initials" aria-hidden="true">{m.initials}</span>
                      <div className="mh-meeting-text">
                        <a className="mh-meeting-title" href={`#/meeting?meeting_id=${id}`}>{m.topic}</a>
                        <span className="mh-meeting-meta">
                          <span className="mh-mono">{m.meetingId}</span>
                          <button type="button" className="mh-link-btn" data-mh-copy={m.meetingId} aria-label="Copy meeting ID">Copy</button>
                          {m.recurring && <span className="mh-badge">Recurring · {m.recurring}</span>}
                          {m.timezone && <span className="mh-muted">{m.timezone}</span>}
                        </span>
                      </div>
                    </div>
                    <div className="mh-meeting-role">{m.organizer ? <span className="mh-badge mh-badge-success">Organizer</span> : <span className="mh-badge mh-badge-violet">Invited</span>}</div>
                    <div className="mh-meeting-actions">
                      {tab === 'upcoming' && <a className="mh-btn mh-btn-sm" href={`#/join?meeting_id=${id}`}>Join</a>}
                      <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/meeting?meeting_id=${id}`}>View</a>
                      {m.organizer ? <>
                        {tab === 'upcoming' && <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/schedule?meeting_id=${id}`}>Edit</a>}
                        {tab !== 'archived' && <Form confirm={`Archive "${m.topic}"? It moves to the Archived tab.`} onValues={() => act.run(() => client.meetings.archiveMeeting({ id: num(m.id) || m.id, meeting_id: m.meetingId }), 'Meeting archived.')}><button className="mh-btn mh-btn-sm mh-btn-secondary">Archive</button></Form>}
                        <Form confirm={`Delete "${m.topic}" (${m.meetingId}) and all its occurrences? This can't be undone.`} onValues={() => act.run(() => client.meetings.deleteMeeting({ meeting_id: m.meetingId }), 'Meeting deleted.')}><button className="mh-btn mh-btn-sm mh-btn-danger-outline">Delete</button></Form>
                      </> : tab === 'upcoming' && (
                        <Form confirm={`Decline "${m.topic}"? The organizer is told you won't attend.`} onValues={() => act.run(() => client.meetings.cancelMeeting({ meeting_id: m.meetingId }), 'Meeting declined.')}><button className="mh-btn mh-btn-sm mh-btn-danger-outline">Decline</button></Form>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <Pager base={`#/meetings?tab=${tab}`} page={page} total={data?.total || 1} />
      </section>
    </Page>
  );
}

const tools = (m: any): [string, string][] => TOOL_KEYS.map(([label, key]) => [label, yesNo(setting(m, key))]);

export function MeetingDetails({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const id = params.meeting_id || '';
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token || !id) return null;
    const r = await client.meetings.viewMeeting({ meeting_id: id });
    return { m: objFrom(r, ['meeting']), occurrences: listFrom(r, ['occurrences']), attendees: listFrom(r, ['meeting_attendees']) };
  }, [s.token, id]);
  const act = useAction(reload);
  const deleted = () => { window.location.hash = '#/meetings'; };
  const m = data?.m, row = m ? meetingRow(m) : null;
  const link = m ? text(m.joinURL || m.join_url || m.meeting_link, '') : '';
  return (
    <Page title="Meeting details" subtitle="What the meeting is, who is invited, and its occurrences." errors={[act.error, error]} notice={act.notice}
      methods={['meetings.viewMeeting', 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)', 'meetings.updateOccurrence', 'meetings.deleteOccurrence']}>
      {loading && s.token && id ? <Loading /> : !m || !row ? (
        <section className="mh-card">{s.token ? <><Empty heading="Meeting not loaded" text="Open a meeting from the Meetings page." /><a className="mh-btn mh-btn-secondary" href="#/meetings">Back to meetings</a></> : <NotConnected what="this meeting" />}</section>
      ) : <>
        <section className="mh-card">
          <div className="mh-card-header"><h2>{row.topic}</h2>
            <span className="mh-btn-group"><a className="mh-btn mh-btn-sm" href={`#/join?meeting_id=${encodeURIComponent(id)}`}>Join</a>{row.organizer && <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/schedule?meeting_id=${encodeURIComponent(id)}`}>Edit</a>}</span>
          </div>
          <Kv rows={[['Topic', row.topic], ['Meeting ID', <>{id}<Copy value={id} /></>, 'mh-mono'], ['Passcode', text(m.passcode)], ['Starts', row.starts], ['Time zone', text(m.timezone)],
            ['Duration', row.duration], ['Agenda', text(m.agenda || m.meeting_agenda)], ['Recurring', row.recurring || 'No'],
            ['Join link', link ? <><a href={link} target="_blank" rel="noopener">{link}</a><Copy value={link} /></> : '—'], ...tools(m)]} />
          <div className="mh-form-actions mh-mt">
            {row.organizer ? <>
              <Form confirm="Archive this meeting? It moves to the Archived tab." onValues={async () => { if (await act.run(() => client.meetings.archiveMeeting({ id: num(m.id) || m.id, meeting_id: id }), 'Meeting archived.')) window.location.hash = '#/meetings?tab=archived'; }}><button className="mh-btn mh-btn-secondary">Archive meeting</button></Form>
              <Form confirm={`Delete ${id} and all its occurrences? This can't be undone.`} onValues={async () => { if (await act.run(() => client.meetings.deleteMeeting({ meeting_id: id }), 'Meeting deleted.')) deleted(); }}><button className="mh-btn mh-btn-danger">Delete meeting</button></Form>
            </> : <Form confirm="Decline this meeting? The organizer is told you won't attend." onValues={() => act.run(() => client.meetings.cancelMeeting({ meeting_id: id }), 'Meeting declined.')}><button className="mh-btn mh-btn-secondary">Decline</button></Form>}
          </div>
        </section>
        <section className="mh-card">
          <div className="mh-card-header"><h2>Invitees</h2></div>
          {!data!.attendees.length ? <p className="mh-muted">Nobody is invited yet.</p> : (
            <div className="mh-table-wrap"><table className="mh-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
              <tbody>{data!.attendees.map((a, i) => <tr key={i}><td>{contactName(a)}</td><td>{text(a.email)}</td><td>{bool(a.is_host) ? 'Moderator' : 'Participant'}</td></tr>)}</tbody></table></div>
          )}
        </section>
        {row.organizer && (row.recurring || data!.occurrences.length > 1) && (
          <section className="mh-card">
            <div className="mh-card-header"><h2>Occurrences</h2><span className="mh-muted">Change or remove one date of the series.</span></div>
            {!data!.occurrences.length && <p className="mh-muted">No occurrences left.</p>}
            {data!.occurrences.map(o => {
              const oid = first(o, ['occurrence_id', 'id'], '');
              return (
                <div className="mh-card" key={oid}>
                  <div className="mh-row mh-between"><strong>{text(first(o, ['meeting_at', 'start_time'], null))}</strong><span className="mh-muted mh-mono">#{oid}</span></div>
                  <Form className="mh-form mh-mt" onValues={v => act.run(() => {
                    const t = to12h(v.time);
                    return client.meetings.updateOccurrence({ meeting_id: id, occurrence_id: num(oid) || oid, meeting_date: toDmy(v.date), meeting_time: t.time, meeting_meridiem: t.meridiem, timezone: text(m.timezone, 'UTC') });
                  }, 'Occurrence updated.')}>
                    <div className="mh-form-row">
                      <div className="mh-field"><label htmlFor={`od-${oid}`}>Date</label><input className="mh-input" id={`od-${oid}`} name="date" type="date" required /></div>
                      <div className="mh-field"><label htmlFor={`ot-${oid}`}>Time</label><input className="mh-input" id={`ot-${oid}`} name="time" type="time" required /></div>
                    </div>
                    <div className="mh-form-actions"><button className="mh-btn mh-btn-sm">Edit this occurrence</button></div>
                  </Form>
                  <Form confirm="Remove this occurrence from the series? The other occurrences stay." onValues={() => act.run(() => client.meetings.deleteOccurrence({ meeting_id: id, occurrence_id: num(oid) || oid }), 'Occurrence deleted.')}>
                    <button className="mh-btn mh-btn-sm mh-btn-ghost">Delete this occurrence</button>
                  </Form>
                </div>
              );
            })}
          </section>
        )}
      </>}
    </Page>
  );
}

function defaults(m?: any) {
  const t = new Date(Date.now() + 3600000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = {
    meeting_name: '', passcode: String(Math.floor(100000 + Math.random() * 900000)), agenda: '', date: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`,
    time: `${pad(t.getHours())}:00`, duration: '60', timezone: browserTz(), options: ['ALLOW_GUEST', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'],
    presentation_mode: true, share_audio: true, share_video: true
  };
  if (!m) return { ...d, ...recurrenceValues({}) };
  const on = (k: string) => { const v = setting(m, k); return v === undefined || bool(v); };
  const [date = d.date, time = d.time] = String(m.start_time || '').split(' ');
  return { ...d, meeting_name: text(m.topic || m.meeting_name, ''), passcode: text(m.passcode, ''), agenda: text(m.agenda, ''), timezone: text(m.timezone, d.timezone),
    date, time: time.slice(0, 5), duration: String(minutesOf(m) || 60),
    options: ['ALLOW_GUEST', 'ENABLE_LOBBY', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'].filter(k => bool(setting(m, k))),
    presentation_mode: on('PRESENTATION_MODE'), share_audio: on('SHARE_AUDIO'), share_video: on('SHARE_VIDEO'), ...recurrenceValues(m) };
}

function scheduleBody(f: Record<string, any>) {
  const t = to12h(f.time), minutes = Math.max(15, num(f.duration, 60));
  const body: Record<string, any> = {
    meeting_name: String(f.meeting_name || '').trim(), passcode: String(f.passcode || '').trim(), agenda: f.agenda || '', meeting_date: toDmy(f.date), meeting_time: t.time, meeting_meridiem: t.meridiem,
    duration_hr: Math.floor(minutes / 60), duration_min: minutes % 60, timezone: f.timezone || 'UTC', attend: arr(f.attend).map(Number).filter(Boolean), hostusers: arr(f.hostusers).map(Number).filter(Boolean),
    options: arr(f.options), presentation_mode: bool(f.presentation_mode) ? 1 : 0, share_audio: bool(f.share_audio) ? 1 : 0, share_video: bool(f.share_video) ? 1 : 0,
    send_calendar_invite: bool(f.send_calendar_invite) ? 1 : 0, is_show_portal: 1
  };
  if (f.default_recording_storage) body.default_recording_storage = f.default_recording_storage;
  // The API treats the presence of is_recurring as "recurring", so it is only sent for a series.
  if (f.recurring_type && f.recurring_type !== 'none') {
    Object.assign(body, { is_recurring: 1, recurring_type: f.recurring_type, repeat_interval: Math.max(1, num(f.repeat_interval, 1)) });
    if (f.recurring_type === 'weekly') body.weeklyWeekDays = arr(f.weekdays).map(Number);
    if (f.recurring_type === 'monthly') Object.assign(body, { monthlyBy: 'BYMONTHDAY', monthlyByDay: num(String(f.date || '').split('-')[2], 1) });
    if (f.end_by === 'count') Object.assign(body, { endBy: 'END_TIMES', end_times: Math.max(1, num(f.end_times, 1)) });
    else Object.assign(body, { endBy: 'END_DATETIME', end_date_time: f.end_date || f.date });
  }
  return body;
}

export function Schedule({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const editId = params.meeting_id || '';
  const [rec, setRec] = useState('none');
  const [endBy, setEndBy] = useState('date');
  const [created, setCreated] = useState<null | { name: string; meetingId: string; passcode: string; joinUrl: string }>(null);
  const { data, error } = useLoad(async () => {
    if (!s.token) return { tz: timezones(null), contacts: [] as any[], values: defaults() };
    const [tz, cs, view] = await Promise.all([settled(client.utility.getTimezones()), settled(client.contacts.listContacts({ limit: 100, page: 1, exclude_hosts: 0 })),
      editId ? settled(client.meetings.viewMeeting({ meeting_id: editId })) : Promise.resolve({ data: undefined, error: undefined })]);
    if (view.error) throw view.error;
    return { tz: timezones(tz.data), contacts: listFrom(cs.data, ['contacts']), values: defaults(view.data ? objFrom(view.data, ['meeting']) : undefined) };
  }, [s.token, editId]);
  const act = useAction();
  // Editing a series starts from its saved recurrence.
  useEffect(() => { if (data) { setRec(data.values.recurring_type); setEndBy(data.values.end_by); } }, [data]);
  if (!data) return <Page title="Schedule" subtitle="Create a meeting now, or schedule one for later." methods={[]} errors={[error]}><Loading /></Page>;
  const v = data.values;
  const tz = data.tz.includes(v.timezone) ? data.tz : [v.timezone, ...data.tz];
  const fe = (k: string) => fieldError(act.error, k);
  return (
    <Page title="Schedule" subtitle="Create a meeting now, or schedule one for later." errors={[act.error, error]}
      methods={['utility.getTimezones', 'contacts.listContacts', 'meetings.scheduleMeeting', 'meetings.editMeeting', 'meetings.viewMeeting']}>
      {created && (
        <section className="mh-card">
          <div className="mh-alert mh-alert-success"><strong>{editId ? 'Meeting saved' : 'Meeting scheduled'}</strong>Share the link or choose how to join.</div>
          <Kv rows={[['Meeting name', created.name], ['Meeting ID', <>{created.meetingId}<Copy value={created.meetingId} /></>, 'mh-mono'], ['Passcode', created.passcode, 'mh-mono'],
            ['Join link', created.joinUrl ? <><a href={created.joinUrl} target="_blank" rel="noopener">{created.joinUrl}</a><Copy value={created.joinUrl} /></> : '—']]} />
          <div className="mh-form-actions mh-mt">
            <a className="mh-btn mh-btn-secondary" href={`#/meeting?meeting_id=${encodeURIComponent(created.meetingId)}`}>View meeting</a>
            <a className="mh-btn" href={`#/join?meeting_id=${encodeURIComponent(created.meetingId)}`}>Choose how to join</a>
          </div>
        </section>
      )}
      {editId && <div className="mh-alert mh-alert-info" role="status">Editing meeting <span className="mh-mono">{editId}</span>. Saving updates it for everyone invited.</div>}
      <div className="mh-schedule-layout">
        <Form key={editId + v.meeting_name} className="mh-form mh-schedule-main" onValues={f => act.run(async () => {
          const body = scheduleBody(f);
          if (editId) body.meeting_id = editId;
          const r: any = editId ? await client.meetings.editMeeting(body as any) : await client.meetings.scheduleMeeting(body as any);
          const m = objFrom(r, ['meeting', 'data']);
          setCreated({ name: text(m.topic || m.meeting_name || body.meeting_name), meetingId: text(m.meeting_id || editId), passcode: text(m.passcode || m.pcode || body.passcode), joinUrl: text(m.joinURL || m.join_url || m.meeting_link, '') });
          window.scrollTo(0, 0);
        }, editId ? 'Meeting saved.' : 'Meeting scheduled.')}>
          <fieldset className="mh-section">
            <legend className="mh-section-title"><span className="mh-step">1</span>Basics</legend>
            <div className="mh-form-row">
              <div className="mh-field"><label htmlFor="f-name">Meeting name</label><input className="mh-input" id="f-name" name="meeting_name" required placeholder="Weekly sync" defaultValue={v.meeting_name} aria-invalid={fe('meeting_name') ? true : undefined} />{fe('meeting_name') && <span className="mh-error-text">{fe('meeting_name')}</span>}</div>
              <div className="mh-field"><label htmlFor="f-pass">Passcode</label><input className="mh-input" id="f-pass" name="passcode" required minLength={6} defaultValue={v.passcode} aria-invalid={fe('passcode') ? true : undefined} />{fe('passcode') && <span className="mh-error-text">{fe('passcode')}</span>}</div>
            </div>
            <div className="mh-field"><label htmlFor="f-agenda">Agenda</label><textarea className="mh-textarea" id="f-agenda" name="agenda" rows={2} defaultValue={v.agenda} /></div>
          </fieldset>
          <fieldset className="mh-section">
            <legend className="mh-section-title"><span className="mh-step">2</span>When</legend>
            <div className="mh-form-row">
              <div className="mh-field"><label htmlFor="f-date">Date</label><input className="mh-input" id="f-date" name="date" type="date" required defaultValue={v.date} /></div>
              <div className="mh-field"><label htmlFor="f-time">Time</label><input className="mh-input" id="f-time" name="time" type="time" required defaultValue={v.time} /></div>
              <div className="mh-field"><label htmlFor="f-dur">Duration</label><select className="mh-select" id="f-dur" name="duration" defaultValue={v.duration}>
                {[[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30 min'], [120, '2 h'], [180, '3 h']].map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></div>
              <div className="mh-field"><label htmlFor="f-tz">Time zone</label><select className="mh-select" id="f-tz" name="timezone" defaultValue={v.timezone}>{tz.map(z => <option key={z}>{z}</option>)}</select></div>
            </div>
            <fieldset className="mh-fieldset"><legend>Repeat</legend>
              <div className="mh-form-row">
                <div className="mh-field"><label htmlFor="f-rep">Repeats</label><select className="mh-select" id="f-rep" name="recurring_type" value={rec} onChange={e => setRec(e.target.value)}>
                  <option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></div>
                {rec !== 'none' && <>
                  <div className="mh-field"><label htmlFor="f-int">Every</label><input className="mh-input" id="f-int" name="repeat_interval" type="number" min={1} max={15} defaultValue={v.repeat_interval} /></div>
                  <div className="mh-field"><label htmlFor="f-endby">Ends</label><select className="mh-select" id="f-endby" name="end_by" value={endBy} onChange={e => setEndBy(e.target.value)}><option value="date">On a date</option><option value="count">After a number of times</option></select></div>
                  {endBy === 'date' ? <div className="mh-field"><label htmlFor="f-end">End date</label><input className="mh-input" id="f-end" name="end_date" type="date" defaultValue={v.end_date} /></div>
                    : <div className="mh-field"><label htmlFor="f-times">Times</label><input className="mh-input" id="f-times" name="end_times" type="number" min={1} max={60} defaultValue={v.end_times} /></div>}
                </>}
              </div>
              {rec === 'weekly' && <div className="mh-checks mh-mt">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => <label key={d} className="mh-check"><input type="checkbox" name="weekdays" value={i + 1} defaultChecked={v.weekdays.includes(String(i + 1))} /> {d}</label>)}</div>}
              <p className="mh-hint mh-mt">Weekdays apply to weekly meetings. Monthly meetings repeat on the same day of the month.</p>
            </fieldset>
          </fieldset>
          <fieldset className="mh-section">
            <legend className="mh-section-title"><span className="mh-step">3</span>People</legend>
            {!data.contacts.length ? <p className="mh-hint">{s.token ? 'No contacts yet. Add some on the Contacts page.' : 'Contacts load once you are connected.'}</p> : <>
              <div className="mh-form-row">
                {([['attend', 'Participants'], ['hostusers', 'Moderators']] as const).map(([name, label]) => (
                  <div className="mh-field" key={name}><label htmlFor={`f-${name}`}>{label}</label>
                    <select className="mh-select" id={`f-${name}`} name={name} multiple size={6}>{data.contacts.map(c => <option key={c.id} value={c.id}>{contactName(c)}{c.email ? ` · ${c.email}` : ''}</option>)}</select></div>
                ))}
              </div><p className="mh-hint">Hold Ctrl or Cmd to pick several.</p></>}
          </fieldset>
          <fieldset className="mh-section">
            <legend className="mh-section-title"><span className="mh-step">4</span>Meeting tools</legend>
            <div className="mh-tools">
              {([['W', '', 'Whiteboard', 'options', 'WHITE_BOARD', v.options.includes('WHITE_BOARD')], ['L', 'warning', 'LivePad', 'options', 'LIVEPAD', v.options.includes('LIVEPAD')],
                ['P', 'success', 'Presentation mode', 'presentation_mode', '1', v.presentation_mode], ['A', 'violet', 'Share audio', 'share_audio', '1', v.share_audio],
                ['V', '', 'Share video', 'share_video', '1', v.share_video]] as [string, string, string, string, string, boolean][]).map(([mark, tone, label, name, value, on]) => (
                <label key={label} className="mh-tool"><span className={`mh-tool-mark${tone ? ` mh-tool-mark-${tone}` : ''}`}>{mark}</span><span>{label}</span><input type="checkbox" name={name} value={value} defaultChecked={on} /></label>
              ))}
            </div>
            <div className="mh-checks">
              {[['ALLOW_GUEST', 'Guest join'], ['ENABLE_LOBBY', 'Lobby'], ['JOIN_ANYTIME', 'Join anytime']].map(([k, l]) => <label key={k} className="mh-check"><input type="checkbox" name="options" value={k} defaultChecked={v.options.includes(k)} /> {l}</label>)}
              <label className="mh-check"><input type="checkbox" name="send_calendar_invite" value="1" defaultChecked /> Send calendar invite</label>
            </div>
            <div className="mh-field"><label htmlFor="f-storage">Recording storage</label><select className="mh-select" id="f-storage" name="default_recording_storage">
              <option value="">Account default</option><option value="Local">Meet Hour cloud</option><option value="Dropbox">Dropbox</option><option value="OneDrive">OneDrive</option><option value="Custom">Custom storage</option></select></div>
            <p className="mh-hint">Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video in the meeting.</p>
          </fieldset>
          <div className="mh-form-actions"><a className="mh-btn mh-btn-secondary" href="#/meetings">Cancel</a><button type="submit" className="mh-btn" disabled={!s.token}>{editId ? 'Save meeting' : 'Schedule a meeting'}</button></div>
        </Form>
      </div>
    </Page>
  );
}

type JoinAs = 'moderator' | 'participant' | 'guest';

export function Join({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const meetingId = params.meeting_id || '';
  const [conference, setConference] = useState<null | { roomName: string; jwt?: string; pcode?: string; name?: string; as: JoinAs }>(null);
  const { data, error } = useLoad(async () => {
    const cfg = await loadConfig().catch(() => null);
    const out = { apiKey: cfg?.api_key || '', meeting: null as null | ReturnType<typeof meetingRow>, attendees: [] as any[] };
    if (!s.token || !meetingId) return out;
    const r = await client.meetings.viewMeeting({ meeting_id: meetingId });
    out.meeting = meetingRow(objFrom(r, ['meeting']));
    out.attendees = listFrom(r, ['meeting_attendees']);
    return out;
  }, [s.token, meetingId]);
  const act = useAction();
  const methods = ['meetings.viewMeeting', 'meetings.generateJwt', '<MeetHourMeeting />'];
  const m = data?.meeting;
  const summary = m ? [m.when.day, m.when.time, m.duration, m.meetingId].filter(Boolean).join(' · ') : '';
  if (conference && data) {
    return (
      <Page title="Join" subtitle="Choose a meeting and how you want to join." methods={methods} errors={[act.error]}>
        <div className="mh-join-layout">
          <section className="mh-card mh-join-side">
            <div className="mh-meeting-summary">
              <span className="mh-eyebrow">Meeting</span>
              <strong>{m?.topic || conference.roomName}</strong>
              {summary && <span className="mh-muted">{summary}</span>}
              <button type="button" className="mh-link-btn" style={{ alignSelf: 'flex-start', padding: 0, fontSize: 'inherit' }} onClick={() => setConference(null)}>Join another meeting</button>
            </div>
            <p className="mh-muted">Joined as <strong>{{ moderator: 'moderator (JWT)', participant: 'participant (contact JWT)', guest: 'guest (no JWT)' }[conference.as]}</strong>.</p>
          </section>
          <section className="mh-stage" aria-label="Conference">
            <MeetHourMeeting
              apiKey={data.apiKey}
              width="100%"
              height="100%"
              roomName={conference.roomName}
              jwt={conference.jwt || undefined}
              pcode={conference.pcode || undefined}
              userInfo={conference.name ? { displayName: conference.name, email: '' } : undefined}
              getIFrameRef={(node: HTMLDivElement) => { node.className = 'mh-conference'; }}
              onReadyToClose={() => setConference(null)}
            />
          </section>
        </div>
      </Page>
    );
  }
  const you = s.user.email;
  const people: [JoinAs, string, string, string, string][] = [
    ['moderator', '', initials(you || 'You'), you ? `You (${you})` : 'You', 'Moderator · JWT from meetings.generateJwt'],
    ['participant', 'success', 'P', 'Participant', 'An invitee · contact JWT'],
    ['guest', 'warning', 'G', 'Guest', 'No JWT · name below or asked in the meeting']
  ];
  return (
    <Page title="Join" subtitle="Choose a meeting and how you want to join." methods={methods} errors={[act.error, error]}>
      <div className="mh-join-layout">
        <Form className="mh-card mh-form mh-join-side" onValues={f => act.run(async () => {
          const id = String(f.meeting_id || '').trim();
          if (f.load) { window.location.hash = `#/join?meeting_id=${encodeURIComponent(id)}`; return; }
          const as = (f.as || 'guest') as JoinAs;
          if (!data?.apiKey) throw new Error('Set MEETHOUR_API_KEY in the Node.js example to load the conference script.');
          const conf = { roomName: id, pcode: data.meeting?.pcode || '', name: f.name || '', as, jwt: '' };
          if (as !== 'guest') {
            if (!s.token) throw new Error('Joining with a token needs a connection. Join as a guest, or connect in Settings.');
            const body: Record<string, any> = { meeting_id: id };
            if (as === 'participant' && f.contact_id) body.contact_id = num(f.contact_id) || f.contact_id;
            const r: any = await client.meetings.generateJwt(body as any);
            conf.jwt = first(r, ['jwt'], first(r.data || {}, ['jwt'], ''));
          }
          setConference(conf);
        })}>
          {m && (
            <div className="mh-meeting-summary">
              <span className="mh-eyebrow">Meeting</span>
              <strong>{m.topic}</strong>
              <span className="mh-muted">{summary}{m.timezone ? ` · ${m.timezone}` : ''}</span>
            </div>
          )}
          <div className="mh-field"><label htmlFor="j-id">Meeting ID</label><input className="mh-input mh-mono" id="j-id" name="meeting_id" required defaultValue={meetingId} placeholder="MH1234567890" /></div>
          <h2>Join as</h2>
          <div className="mh-people" role="radiogroup" aria-label="Join as">
            {people.map(([k, tone, avatar, name, role]) => (
              <label key={k} className="mh-person">
                <input type="radio" name="as" value={k} defaultChecked={k === 'moderator'} />
                <span className={`mh-avatar${tone ? ` mh-avatar-${tone}` : ''}`} aria-hidden="true">{avatar}</span>
                <span className="mh-person-text"><span className="mh-person-name">{name}</span><span className="mh-person-role">{role}</span></span>
              </label>
            ))}
          </div>
          <div className="mh-field"><label htmlFor="j-contact">Participant</label>
            <select className="mh-select" id="j-contact" name="contact_id"><option value="">Choose an invitee</option>
              {(data?.attendees || []).map((a, i) => <option key={i} value={first(a, ['contact_id', 'id'], '')}>{contactName(a)}</option>)}</select>
            <span className="mh-hint">{m ? 'Invitees of this meeting.' : 'Press Load meeting to list invitees.'}</span>
          </div>
          <div className="mh-field"><label htmlFor="j-name">Your name (guest)</label><input className="mh-input" id="j-name" name="name" placeholder="Guest" /></div>
          <div className="mh-form-actions">
            <button type="submit" className="mh-btn mh-btn-secondary" name="load" value="1" formNoValidate disabled={!s.token}>Load meeting</button>
            <button type="submit" className="mh-btn mh-btn-lg">Join</button>
          </div>
          {data && !data.apiKey && <p className="mh-hint">Set <code>MEETHOUR_API_KEY</code> in the Node.js example to load the conference.</p>}
        </Form>
        <section className="mh-stage" aria-label="Conference">
          <div className="mh-stage-empty">
            <span className="mh-stage-icon"><i className="mh-ico mh-ico-join" aria-hidden="true" /></span>
            <strong>Your meeting opens here</strong>
            <p>Pick who you join as, then Join. The conference loads in this panel.</p>
            <span className="mh-stage-note">Embedded with the Meet Hour web SDK</span>
          </div>
        </section>
      </div>
    </Page>
  );
}
