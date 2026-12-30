import { client } from '../backend';
import { Empty, Form, Loading, NotConnected, Page, Pager, Stats, settled, useAction, useLoad, useSession } from '../ui';
import { first, listFrom, num, objFrom, planMessage, text } from '../util';

const RECORDING_LISTS = ['meethour_recordings', 'dropbox_recordings', 'onedrive_recordings', 'custom_recordings', 'recordings'];

export function Recordings({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const page = Math.max(1, num(params.page, 1));
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token) return null;
    const [list, one] = await Promise.all([
      settled(client.recordings.listRecordings({ limit: 20, page, filter_by: 'Local' })),
      params.recording_id ? settled(client.recordings.getRecording({ recording_id: num(params.recording_id) || params.recording_id })) : Promise.resolve({ data: undefined, error: undefined })
    ]);
    const seen = new Set();
    const rows: any[] = [];
    RECORDING_LISTS.forEach(k => listFrom(list.data, [k]).forEach(x => {
      const id = first(x, ['recording_id', 'id'], '');
      if (seen.has(id)) return;
      seen.add(id);
      rows.push({ id, name: text(first(x, ['recording_name', 'topic', 'meeting_name'], null)), meetingId: text(x.meeting_id, ''), date: text(first(x, ['recording_date', 'created_at'], null)),
        size: text(first(x, ['recording_size', 'size'], null)), duration: text(first(x, ['duration', 'recording_duration'], null)), storage: text(x.recording_type || x.storage, k.replace('_recordings', '')),
        url: first(x, ['recording_path', 'video_share_url', 'download_url'], '') });
    }));
    const rec = one.data ? objFrom(one.data, ['recording', 'data']) : null;
    return { error: list.error || one.error, rows,
      playing: rec ? { name: text(rec.recording_name, `Recording ${params.recording_id}`), url: first(rec, ['recording_path', 'video_share_url', 'download_url', 'url'], ''), download: first(rec, ['download_url', 'recording_path'], '') } : null };
  }, [s.token, page, params.recording_id]);
  const act = useAction(reload);
  return (
    <Page title="Recordings" subtitle="Cloud recordings of your meetings." errors={[act.error, error, data?.error]} notice={act.notice}
      methods={['recordings.listRecordings', 'recordings.getRecording', 'recordings.deleteRecording', 'storage.saveDefaultStorage']}>
      <section className="mh-card">
        <div className="mh-card-header"><h2>Default storage</h2><span className="mh-muted">Where new recordings are saved.</span></div>
        <Form className="mh-row" onValues={v => act.run(() => client.storage.saveDefaultStorage({ default_recording_storage: v.default_recording_storage }), `New recordings go to ${v.default_recording_storage}.`)}>
          <label htmlFor="r-storage" className="mh-sr-only">Default storage</label>
          <select className="mh-select" id="r-storage" name="default_recording_storage"><option value="Local">Meet Hour cloud</option><option value="Dropbox">Dropbox</option><option value="OneDrive">OneDrive</option><option value="Custom">Custom storage</option></select>
          <button className="mh-btn mh-btn-secondary" disabled={!s.token}>Save</button>
        </Form>
      </section>
      {data?.playing && (
        <section className="mh-card">
          <div className="mh-card-header"><h2>{data.playing.name}</h2><a className="mh-btn mh-btn-sm mh-btn-secondary" href="#/recordings">Close</a></div>
          {data.playing.url ? <>
            <video controls preload="metadata" style={{ width: '100%', maxHeight: '60vh', borderRadius: 12, background: '#000' }} src={data.playing.url} />
            <div className="mh-form-actions mh-mt"><a className="mh-btn" href={data.playing.download || data.playing.url} download target="_blank" rel="noopener">Download</a></div>
          </> : <p className="mh-muted">This recording has no playable URL yet.</p>}
        </section>
      )}
      <section className="mh-card">
        {!s.token ? <NotConnected what="your recordings" /> : loading ? <Loading /> : !data?.rows.length ? <Empty heading="No recordings yet" text="Record a meeting and it appears here." /> : <>
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Meeting</th><th>Date</th><th>Size</th><th>Duration</th><th>Storage</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>{data.rows.map(r => (
              <tr key={r.id}>
                <td><strong>{r.name}</strong><br /><span className="mh-muted mh-mono">{r.meetingId}</span></td><td>{r.date}</td><td>{r.size}</td><td>{r.duration}</td>
                <td><span className="mh-badge mh-badge-muted">{r.storage}</span></td>
                <td className="mh-actions">
                  <a className="mh-btn mh-btn-sm" href={`#/recordings?recording_id=${r.id}`}>Play</a>{' '}
                  {r.url && <><a className="mh-btn mh-btn-sm mh-btn-secondary" href={r.url} download target="_blank" rel="noopener">Download</a>{' '}</>}
                  <Form style={{ display: 'inline' }} confirm={`Delete the recording "${r.name}"? This cannot be undone.`} onValues={() => act.run(() => client.recordings.deleteRecording({ recording_id: num(r.id) || r.id }), 'Recording deleted.')}><button className="mh-btn mh-btn-sm mh-btn-ghost">Delete</button></Form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
          <Pager base="#/recordings" page={page} total={data.rows.length >= 20 ? page + 1 : page} />
        </>}
      </section>
    </Page>
  );
}

export function Transcriptions({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const { data, error, loading } = useLoad(async () => {
    if (!s.token) return null;
    const [quota, list, one] = await Promise.all([settled(client.recordings.getTranscriptionQuota()), settled(client.recordings.listTranscriptions({ limit: 20, page: 1 })),
      params.transcription_id ? settled(client.recordings.viewTranscription({ transcription_id: num(params.transcription_id) || params.transcription_id })) : Promise.resolve({ data: undefined, error: undefined })]);
    const q = objFrom(quota.data, ['quota', 'data']);
    let transcript = null;
    if (one.data) {
      const t = objFrom(one.data, ['transcription', 'data']);
      const lines = listFrom(t, ['transcript', 'segments', 'lines']);
      transcript = lines.length
        ? lines.map(x => ({ who: text(first(x, ['speaker', 'name', 'participant'], null), ''), at: text(first(x, ['time', 'start', 'timestamp'], null), ''), text: text(first(x, ['text', 'content'], null), '') }))
        : [{ who: '', at: '', text: text(first(t, ['transcript', 'text', 'content'], null), 'No transcript text.') }];
    }
    return { error: quota.error || list.error || one.error, rows: listFrom(list.data, ['transcriptions']), transcript,
      quota: [['Used', text(first(q, ['used_min', 'used_minutes', 'used'], null), '0')], ['Quota', text(first(q, ['max_transcription_min', 'total_minutes', 'total'], null))], ['Remaining', text(first(q, ['remaining_min', 'remaining_minutes', 'remaining'], null))]] as [string, string][] };
  }, [s.token, params.transcription_id]);
  return (
    <Page title="Transcriptions" subtitle="Meeting transcripts and your transcription quota." errors={[error, data?.error]}
      methods={['recordings.getTranscriptionQuota', 'recordings.listTranscriptions', 'recordings.viewTranscription']}>
      {data && <Stats items={data.quota} />}
      {data?.transcript && (
        <section className="mh-card">
          <div className="mh-card-header"><h2>Transcript #{params.transcription_id}</h2><a className="mh-btn mh-btn-sm mh-btn-secondary" href="#/transcriptions">Close</a></div>
          {data.transcript.map((l, i) => <p key={i}>{l.at && <span className="mh-muted mh-mono">{l.at} </span>}{l.who && <strong>{l.who}: </strong>}{l.text}</p>)}
        </section>
      )}
      <section className="mh-card">
        {!s.token ? <NotConnected what="your transcriptions" /> : loading ? <Loading /> : !data?.rows.length ? <Empty heading="No transcripts yet" text="Turn on transcription in a meeting to get one." /> : (
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Meeting</th><th>Date</th><th>Language</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>{data.rows.map((t, i) => (
              <tr key={i}><td>{text(first(t, ['topic', 'meeting_name', 'meeting_id'], null))}</td><td>{text(first(t, ['created_at', 'date'], null))}</td><td>{text(t.language)}</td>
                <td className="mh-actions"><a className="mh-btn mh-btn-sm" href={`#/transcriptions?transcription_id=${first(t, ['transcription_id', 'id'], '')}`}>View</a></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </Page>
  );
}

export function Analytics({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const now = new Date();
  const from = params.from || new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  const to = params.to || now.toISOString().slice(0, 10);
  const { data, error, loading } = useLoad(async () => {
    if (!s.token) return null;
    const none = Promise.resolve({ data: undefined, error: undefined });
    const [usage, list, feedback, v12, v13] = await Promise.all([
      settled(client.analytics.usageAnalytics({ from_date: from, to_date: to })), settled(client.analytics.listAnalytics({ limit: 20, page: 1 })),
      settled(client.analytics.meetingFeedback({ from_date: from, to_date: to, limit: 20, page: 1 })),
      params.meeting_id ? settled(client.analytics.meetingAnalytics({ meeting_id: params.meeting_id })) : none,
      params.meeting_id ? settled(client.analytics.meetingAnalyticsV13({ meeting_id: params.meeting_id })) : none
    ]);
    const u = objFrom(usage.data, ['usage', 'data']);
    return {
      // Usage analytics and feedback need a higher plan: show the API's message as a notice, not an error.
      plans: [usage.error, feedback.error].filter(e => planMessage(e)).map(e => e!.message),
      error: [usage.error, list.error, feedback.error].find(e => e && !planMessage(e)),
      stats: [['Meetings', num(first(u, ['total_meetings', 'meetings', 'meetings_count'], 0))], ['Minutes', num(first(u, ['total_minutes', 'minutes', 'meeting_minutes'], 0))],
        ['Participants', num(first(u, ['total_participants', 'participants', 'participants_count'], 0))]] as [string, number][],
      rows: listFrom(list.data, ['meeting_analytics', 'analytics', 'meetings']), feedback: listFrom(feedback.data, ['feedback', 'ratings']),
      detail: params.meeting_id ? { v12: v12.data || v12.error, v13: v13.data || v13.error } : null
    };
  }, [s.token, from, to, params.meeting_id]);
  return (
    <Page title="Analytics" subtitle="How your meetings are used." errors={[error, data?.error]}
      methods={['analytics.usageAnalytics', 'analytics.listAnalytics', 'analytics.meetingAnalytics', 'analytics.meetingAnalyticsV13', 'analytics.meetingFeedback']}>
      {data?.plans.map(m => <div key={m} className="mh-alert mh-alert-warning" role="status"><strong>Not in your plan</strong>{m} <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div>)}
      <section className="mh-card">
        <Form className="mh-row" onValues={v => { window.location.hash = `#/analytics?from=${v.from}&to=${v.to}`; }}>
          <label htmlFor="a-from">From</label><input className="mh-input" id="a-from" name="from" type="date" defaultValue={from} />
          <label htmlFor="a-to">To</label><input className="mh-input" id="a-to" name="to" type="date" defaultValue={to} />
          <button className="mh-btn mh-btn-secondary">Apply</button>
        </Form>
      </section>
      {data && <Stats items={data.stats} />}
      {data?.detail && (
        <section className="mh-card">
          <div className="mh-card-header"><h2>Meeting {params.meeting_id}</h2><a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/analytics?from=${from}&to=${to}`}>Close</a></div>
          <div className="mh-grid mh-grid-2">
            <div><h3>meetingAnalytics (v1.2)</h3><pre className="mh-code">{JSON.stringify(data.detail.v12, null, 2)}</pre></div>
            <div><h3>meetingAnalyticsV13 (v1.3)</h3><pre className="mh-code">{JSON.stringify(data.detail.v13, null, 2)}</pre></div>
          </div>
        </section>
      )}
      <section className="mh-card">
        <div className="mh-card-header"><h2>Per meeting</h2></div>
        {!s.token ? <NotConnected what="analytics" /> : loading ? <Loading /> : !data?.rows.length ? <Empty heading="No meeting analytics yet" /> : (
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Meeting</th><th>Date</th><th>Participants</th><th>Duration</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>{data.rows.map((x, i) => {
              const mid = text(x.meeting_id, '');
              return (
                <tr key={i}><td><strong>{text(first(x, ['topic', 'meeting_name'], null))}</strong><br /><span className="mh-muted mh-mono">{mid}</span></td>
                  <td>{text(first(x, ['meeting_date', 'start_time', 'date'], null))}</td><td>{text(first(x, ['participants', 'participants_count', 'total_participants'], null))}</td><td>{text(first(x, ['duration', 'minutes'], null))}</td>
                  <td className="mh-actions">{mid && <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/analytics?from=${from}&to=${to}&meeting_id=${encodeURIComponent(mid)}`}>Details</a>}</td></tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>
      <section className="mh-card">
        <div className="mh-card-header"><h2>Feedback</h2></div>
        {!data?.feedback.length ? <p className="mh-muted">No ratings in this period.</p> : (
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Meeting</th><th>Rating</th><th>Comment</th><th>From</th></tr></thead>
            <tbody>{data.feedback.map((f, i) => <tr key={i}><td>{text(first(f, ['topic', 'meeting_id'], null))}</td><td><span className="mh-badge">{text(f.rating)}</span></td><td>{text(first(f, ['comment', 'comments'], null))}</td><td>{text(first(f, ['name', 'participant', 'email'], null))}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
    </Page>
  );
}
