import { client, connect, disconnect, loadConfig, BACKEND } from '../backend';
import { Empty, Form, Kv, Loading, Page, Stats, settled, useAction, useLoad, useSession } from '../ui';
import { first, num, objFrom } from '../util';

export function Home() {
  const s = useSession();
  const { data, loading } = useLoad(async () => {
    if (!s.token) return null;
    const [, dash] = await Promise.all([settled(client.account.getUserDetails()), settled(client.account.getDashboard())]);
    const d = objFrom(dash.data, ['data']);
    return {
      error: dash.error,
      stats: [
        ['Upcoming meetings', num(first(d, ['total_upcoming_meeting', 'upcoming_meetings'], 0))],
        ['Contacts', num(first(d, ['total_user_contacts', 'contacts'], 0))],
        ['Recordings', num(first(d, ['total_user_recordings', 'recordings'], 0))]
      ] as [string, number][]
    };
  }, [s.token]);
  return (
    <Page title="Welcome" subtitle="Connect your Meet Hour developer account, then schedule your first meeting." methods={['account.getUserDetails', 'account.getDashboard']} errors={[data?.error]}>
      {loading && s.token ? <Loading /> : data && <Stats items={data.stats} />}
      <section className="mh-card">
        <div className="mh-card-header"><h2>Connection</h2>
          {s.token ? <span className="mh-badge mh-badge-success">Connected</span> : <span className="mh-badge mh-badge-muted">Not connected</span>}
        </div>
        {s.token ? <Kv rows={[['Account', s.user.email], ['Backend', BACKEND, 'mh-mono']]} /> : (
          <p className="mh-muted">This app runs in the browser. It asks the Node.js example ({BACKEND}) for an access token and keeps it in memory; the client secret and password stay on that server.</p>
        )}
      </section>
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
