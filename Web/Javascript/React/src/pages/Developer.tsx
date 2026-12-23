import { MODULE_METHODS } from 'meet-hour-react-web-sdk';
import type { EndpointName } from 'meet-hour-react-web-sdk';
import { useState } from 'react';

import { BACKEND, ENDPOINTS, client, webhookEvents } from '../backend';
import { Copy, Empty, Form, Page, toError, useAction, useLoad } from '../ui';

export function Webhooks() {
  const { data, error, reload } = useLoad(webhookEvents, []);
  const url = `${BACKEND}/webhooks/meethour`;
  const events = data?.events || [];
  return (
    <Page title="Webhooks" subtitle="Events Meet Hour sends to this example." needsConnection={false} errors={[error]}
      methods={['GET /api/webhooks/events (the Node.js example receives and verifies them with webhooks.verifySignature / parseEvent)']}>
      <section className="mh-card">
        <div className="mh-card-header"><h2>Receiver</h2></div>
        <p>A browser cannot receive webhooks, so the Node.js example does it and checks the <code>X-Signature</code> header. Paste its URL in the portal under <strong>Developers &gt; Webhook Setup</strong>:</p>
        <p className="mh-mono">{url}<Copy value={url} /></p>
        <div className="mh-form-actions"><button type="button" className="mh-btn mh-btn-secondary" onClick={reload}>Refresh</button></div>
      </section>
      <section className="mh-card">
        <div className="mh-card-header"><h2>Last {events.length} events</h2><span className="mh-muted">Newest first (up to 50).</span></div>
        {!events.length ? <Empty heading="No events yet" text="Join or leave a meeting, or save a recording, to get one." /> : (
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Event</th><th>Received</th><th>Signature</th><th>Payload</th></tr></thead>
            <tbody>{events.map((e, i) => (
              <tr key={i}><td><strong>{e.type}</strong><br /><span className="mh-muted mh-mono">{e.id}</span></td><td>{e.receivedAt}</td>
                <td><span className={`mh-badge ${e.verified ? 'mh-badge-success' : e.signature === 'invalid' ? 'mh-badge-danger' : 'mh-badge-muted'}`}>{e.signature}</span></td>
                <td><details><summary>Show</summary><pre className="mh-code">{JSON.stringify(e.payload, null, 2)}</pre></details></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </Page>
  );
}

const sample = (name: EndpointName) => JSON.stringify(Object.fromEntries(ENDPOINTS[name].required.map(k => [k, ''])), null, 2);

// Lists every endpoint from the SDK's own table (ENDPOINTS / MODULE_METHODS) and calls it with client.call().
export function Explorer({ params }: { params: Record<string, string> }) {
  const initial = (params.name && params.name in ENDPOINTS ? params.name : 'upcomingMeetings') as EndpointName;
  const [name, setName] = useState<EndpointName>(initial);
  const [body, setBody] = useState(sample(initial));
  const [result, setResult] = useState<null | { ok: boolean; status: string | number; data: unknown }>(null);
  const act = useAction();
  const def = ENDPOINTS[name];
  return (
    <Page title="API Explorer" subtitle="Call any endpoint and see the raw request and response." methods={['client.call(name, body) with the SDK endpoint table']} errors={[act.error]}>
      <section className="mh-card">
        <Form className="mh-form" onValues={() => act.run(async () => {
          let parsed: object;
          try { parsed = body.trim() ? JSON.parse(body) : {}; } catch (e) { throw new Error(`The body is not valid JSON: ${(e as Error).message}`); }
          if (name === 'login' || name === 'refreshToken') throw new Error(`${name} runs on the backend (POST /api/token): the browser never holds the client secret.`);
          try {
            setResult({ ok: true, status: 200, data: await client.call(name, parsed) });
          } catch (e) {
            const err = toError(e);
            setResult({ ok: false, status: err.status || 'error', data: err.body || { message: err.message } });
            throw e;
          }
        })}>
          <div className="mh-field"><label htmlFor="x-name">Endpoint</label>
            <select className="mh-select" id="x-name" name="name" value={name} onChange={e => { const n = e.target.value as EndpointName; setName(n); setBody(sample(n)); setResult(null); }}>
              {Object.entries(MODULE_METHODS).map(([module, names]) => (
                <optgroup key={module} label={module}>{(names as readonly string[]).map(n => <option key={n} value={n}>{module}.{n}</option>)}</optgroup>
              ))}
            </select>
          </div>
          <p className="mh-hint mh-mono">{def.http} {def.versioned ? '/api/v1.2/' : '/'}{def.path}</p>
          <p className="mh-hint">{def.optional.length ? `Optional: ${def.optional.join(', ')}` : 'No optional fields.'}</p>
          <div className="mh-field"><label htmlFor="x-body">JSON body</label><textarea className="mh-textarea mh-mono" id="x-body" rows={10} spellCheck={false} value={body} onChange={e => setBody(e.target.value)} /></div>
          <div className="mh-form-actions"><button className="mh-btn">Send</button></div>
        </Form>
      </section>
      {result && (
        <section className="mh-card">
          <div className="mh-card-header"><h2>Response</h2><span className={`mh-badge ${result.ok ? 'mh-badge-success' : 'mh-badge-danger'}`}>{result.status}</span></div>
          <pre className="mh-code">{JSON.stringify(result.data, null, 2)}</pre>
        </section>
      )}
    </Page>
  );
}
