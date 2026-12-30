import { client, connect, disconnect, loadConfig, BACKEND } from '../backend';
import { Empty, Form, Kv, Loading, Page, Stats, settled, useAction, useLoad, useSession } from '../ui';
import { first, listFrom, meetingRow, num, objFrom } from '../util';

const QUICK: [string, string, string, string, string][] = [
  ['#/schedule', 'schedule', 'light', 'Schedule a meeting', 'Now or for later'],
  ['#/join', 'join', 'warning', 'Join a meeting', 'By meeting ID'],
  ['#/contacts', 'contacts', 'success', 'Contacts', 'People you invite'],
  ['#/recordings', 'recordings', 'violet', 'Recordings', 'Cloud recordings']
];

const startOf = (m: any) => String(first(m, ['start_time', 'meeting_at'], ''));

function NextMeeting({ next }: { next: ReturnType<typeof meetingRow> | null }) {
  return (
    <section className="mh-next-meeting" aria-label="Next meeting">
      {next ? <>
        <div>
          <div className="mh-next-meeting-label">Next meeting</div>
          <div className="mh-next-meeting-title">{next.topic}</div>
          <div className="mh-next-meeting-meta">{[next.when.day, next.when.time, next.duration, next.meetingId].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="mh-btn-group">
          <a className="mh-btn mh-btn-light" href={`#/join?meeting_id=${encodeURIComponent(next.meetingId)}`}><i className="mh-ico mh-ico-join" aria-hidden="true" />Join now</a>
          <a className="mh-btn mh-btn-secondary" href="#/meetings">All meetings</a>
        </div>
      </> : <>
        <div>
          <div className="mh-next-meeting-label">Next meeting</div>
          <div className="mh-next-meeting-title">No upcoming meetings</div>
          <div className="mh-next-meeting-meta mh-empty-next">Schedule one and it shows here.</div>
        </div>
        <div className="mh-btn-group">
          <a className="mh-btn mh-btn-light" href="#/schedule"><i className="mh-ico mh-ico-plus" aria-hidden="true" />Schedule a meeting</a>
          <a className="mh-btn mh-btn-secondary" href="#/meetings">All meetings</a>
        </div>
      </>}
    </section>
  );
}

export function Home() {
  const s = useSession();
  const { data, loading } = useLoad(async () => {
    if (!s.token) return null;
    const [, dash, upcoming] = await Promise.all([settled(client.account.getUserDetails()), settled(client.account.getDashboard()),
      settled(client.meetings.upcomingMeetings({ limit: 10, page: 1 }))]);
    const d = objFrom(dash.data, ['data']);
    // "Next meeting" card: the earliest of the first page of upcoming meetings.
    const next = listFrom(upcoming.data, ['meetings']).slice().sort((a, b) => startOf(a).localeCompare(startOf(b)))[0];
    return {
      error: dash.error || upcoming.error,
      next: next ? meetingRow(next) : null,
      stats: [
        ['Upcoming meetings', num(first(d, ['total_upcoming_meeting', 'upcoming_meetings'], 0))],
        ['Contacts', num(first(d, ['total_user_contacts', 'contacts'], 0))],
        ['Recordings', num(first(d, ['total_user_recordings', 'recordings'], 0))]
      ] as [string, number][]
    };
  }, [s.token]);
  return (
    <Page title="Welcome" subtitle="Connect your Meet Hour developer account, then schedule your first meeting." methods={['account.getUserDetails', 'account.getDashboard', 'meetings.upcomingMeetings']} errors={[data?.error]}>
      {!s.token ? (
        <section className="mh-card">
          <div className="mh-card-header"><h2>Connect your account</h2><span className="mh-badge mh-badge-muted">Not connected</span></div>
          <p className="mh-muted">This app runs in the browser. It asks the Node.js example ({BACKEND}) for an access token and keeps it in memory; the client secret and password stay on that server.</p>
          <div className="mh-form-actions mh-mt"><a className="mh-btn" href="#/settings"><i className="mh-ico mh-ico-settings" aria-hidden="true" />Open Settings</a></div>
        </section>
      ) : loading ? <Loading /> : data && <NextMeeting next={data.next} />}
      <div className="mh-quick-actions">
        {QUICK.map(([href, icon, tone, label, hint]) => (
          <a key={href} className="mh-quick" href={href}>
            <span className={`mh-icon-chip mh-icon-chip-sm mh-icon-chip-${tone}`}><i className={`mh-ico mh-ico-${icon}`} aria-hidden="true" /></span>
            <span>{label}<small>{hint}</small></span>
          </a>
        ))}
      </div>
      {data && <Stats items={data.stats} />}
      <section className="mh-card">
        <div className="mh-card-header"><h2>Next steps</h2></div>
        <ol>
          <li><a href="#/settings">Connect</a> through the Node.js backend.</li>
          <li><a href="#/schedule">Schedule a meeting</a>, then <a href="#/join">join it</a> as moderator, participant or guest.</li>
          <li>See <a href="#/webhooks">webhooks</a> the backend received.</li>
          <li>Try any endpoint in the <a href="#/explorer">API Explorer</a>.</li>
        </ol>
        <div className="mh-form-actions mh-mt"><a className="mh-btn" href="#/schedule">Next: schedule a meeting</a></div>
      </section>
    </Page>
  );
}

export function Settings() {
  const s = useSession();
  const { data, error, reload } = useLoad(loadConfig, []);
  const act = useAction(reload);
  const c = data;
  return (
    <Page title="Settings" subtitle="Your Meet Hour developer credentials. They stay on this server." needsConnection={false}
      methods={['auth.login (on the backend, POST /api/token)', 'auth.refreshToken (on the backend)']} errors={[act.error, error]} notice={act.notice}>
      <section className="mh-card">
        <div className="mh-card-header"><h2>Token backend</h2>
          {s.token ? <span className="mh-badge mh-badge-success">Connected as {s.user.email}</span> : <span className="mh-badge mh-badge-muted">Not connected</span>}
        </div>
        <p className="mh-muted">The client ID, client secret, username and password live in the Node.js example's <code>.env</code>. This app never sees them: it asks that server for an access token and keeps it in memory until you reload.</p>
        {c ? (
          <Kv rows={[['Backend URL', BACKEND, 'mh-mono'], ['Credentials on the backend', c.configured ? 'Yes' : 'No: fill in NodeJS/.env'],
            ['API key (conference script)', c.api_key ? 'Set' : 'Not set'], ['API base URL', c.base_url, 'mh-mono']]} />
        ) : <Empty heading="Backend not reachable" text={`Start the Node.js example on ${BACKEND}.`} />}
        <div className="mh-form-actions mh-mt">
          <Form onValues={() => act.run(connect, 'Connected.')}><button className="mh-btn" disabled={!c?.configured}>{s.token ? 'Reconnect' : 'Save & connect'}</button></Form>
          {s.token && <Form onValues={() => act.run(async () => disconnect(), 'Disconnected. The access token was dropped from memory.')}><button className="mh-btn mh-btn-secondary">Disconnect</button></Form>}
        </div>
      </section>
    </Page>
  );
}
