import { client, download, hasEndpoint, pendingMessage, sdkCall } from '../backend';
import { Copy, Empty, Form, Kv, Loading, NotConnected, Page, Tabs, type ApiError, settled, useAction, useLoad, useSession } from '../ui';
import { arr, bool, browserTz, first, listFrom, num, objFrom, planMessage, text, timezones } from '../util';
import * as W from '../webinar';

const TABS: [string, string][] = [['overview', 'Overview'], ['registration', 'Registration'], ['registrants', 'Registrants'], ['payments', 'Payments'], ['people', 'People']];
const hash = (id: string, tab?: string) => `#/webinars?webinar=${encodeURIComponent(id)}${tab && tab !== 'overview' ? `&tab=${tab}` : ''}`;
const MODES: [string, string][] = [['none', 'No registration'], ['page', 'Meet Hour registration page'], ['external', 'External page']];
const METHODS = ['webinars.listWebinars', 'webinars.scheduleWebinar', 'webinars.viewWebinar', 'webinars.deleteWebinar', 'webinars.webinarToken',
  'webinars.viewRegistration', 'webinars.updateRegistration', 'webinars.uploadRegistrationMedia', 'webinars.createRegistrant', 'webinars.listRegistrants',
  'webinars.viewRegistrant', 'webinars.resendRegistrantEmail', 'webinars.deleteRegistrants', 'webinars.importRegistrants', 'webinars.exportRegistrants',
  'webinars.listWebinarPayments', 'webinars.listParticipants', 'webinars.addParticipant', 'webinars.updateParticipant', 'webinars.removeParticipant', 'contacts.listGroups'];

// People actions: a 404 means portal PR #1581 isn't deployed on this API; shown as a notice, not an error.
const people = (p: Promise<unknown>) => p.catch(e => { if (W.isNotDeployed(e)) throw { pending: true, message: W.PEOPLE_NOT_DEPLOYED }; throw e; });

export function Webinars({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const id = params.webinar || params.room || '';
  const tab = TABS.some(([k]) => k === params.tab) ? params.tab : 'overview';
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token) return null;
    const pending: string[] = [];
    // Methods the installed SDK doesn't have yet answer { pending }: shown as a notice, not an error.
    const note = <T,>(r: { data?: T; error?: ApiError }) => { if (r.error?.pending) { pending.push(r.error.message); r.error = undefined; } return r; };
    const list = await settled(client.webinars.listWebinars());
    const plan = planMessage(list.error);
    const out: any = { plan, error: plan ? undefined : list.error, pending, links: [], registration: null, registrants: [], groups: [], registrant: null, payments: [], participants: [], peopleNotice: '',
      rows: listFrom(list.data, ['schedules', 'webinars', 'meetings', 'items']).map(w => ({ id: text(first(w, ['meeting_id', 'room'], null), ''), title: text(first(w, ['title', 'topic'], null)),
        startAt: text(first(w, ['startAt', 'start_time', 'start_at'], null)), timezone: text(w.timezone, '') })) };
    if (!id) return out;
    const room = { room: id };
    const v = await settled(client.webinars.viewWebinar(room));
    const w = objFrom(v.data, ['webinar', 'data']);
    out.webinar = { title: text(first(w, ['title', 'topic'], null), `Webinar ${id}`), startAt: text(first(w, ['startAt', 'start_time'], null)), endAt: text(first(w, ['endAt', 'end_time'], null)), timezone: text(w.timezone) };
    out.error = out.error || v.error;
    if (tab === 'overview') {
      const t = await Promise.all(W.ROLES.map(role => settled(client.webinars.webinarToken({ room: id, role, name: role === 'visitor' ? 'Audience' : `Example ${role}` }))));
      out.links = W.ROLES.map((role, i) => { const td: any = t[i].data || {}; return { role, url: first(td, ['url', 'join_url', 'link'], first(td.data || {}, ['url', 'join_url', 'link'], '')), error: t[i].error?.message || '' }; });
    } else if (tab === 'registration') {
      const r = note(await settled(sdkCall('viewRegistration', room)));
      out.error = out.error || r.error;
      out.registration = W.registrationValues(r.data || {});
    } else if (tab === 'registrants') {
      const [r, g, one] = await Promise.all([settled(client.webinars.listRegistrants({ room: id, limit: 100, offset: 0 })), settled(client.contacts.listGroups()),
        params.registrant ? settled(sdkCall('viewRegistrant', { room: id, registrant_id: num(params.registrant) || params.registrant })).then(note) : Promise.resolve({ data: undefined, error: undefined })]);
      out.error = out.error || r.error || one.error;
      out.registrants = W.registrantRows(r.data);
      out.groups = listFrom(g.data, ['groups', 'contact_groups']);
      if (one.data) { const x = objFrom(one.data, ['registrant']); out.registrant = { name: [x.first_name, x.last_name].filter(Boolean).join(' ') || text(x.name), email: text(x.email, ''), joinUrl: text(x.join_url, '') }; }
      if (!hasEndpoint('exportRegistrants')) pending.push(pendingMessage('exportRegistrants'));
    } else if (tab === 'payments') {
      const r = note(await settled(sdkCall('listWebinarPayments', room)));
      out.error = out.error || r.error;
      out.payments = W.paymentRows(r.data);
    } else if (tab === 'people') {
      const r = note(await settled(sdkCall('listParticipants', room)));
      if (W.isNotDeployed(r.error)) out.peopleNotice = W.PEOPLE_NOT_DEPLOYED; else out.error = out.error || r.error;
      out.participants = W.participantRows(r.data);
    }
    out.pending = [...new Set(pending)];
    return out;
  }, [s.token, id, tab, params.registrant]);
  const act = useAction(reload);
  const tz = browserTz();
  const d = data;
  const r = d?.registration || W.registrationValues({});
  return (
    <Page title="Webinars" subtitle="Webinars with registration, panelists and an audience." methods={METHODS} errors={[act.error, error, d?.error]} notice={act.notice} infos={[act.info, ...(d?.pending || [])]}>
      {d?.plan && <div className="mh-alert mh-alert-warning" role="status"><strong>Webinars need the Webinar plan</strong>{d.plan} <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div>}
      {id && d?.webinar && (
        <section className="mh-card">
          <div className="mh-card-header"><h2>{d.webinar.title}</h2><a className="mh-btn mh-btn-sm mh-btn-secondary" href="#/webinars">All webinars</a></div>
          <Tabs current={tab} items={TABS.map(([k, l]) => [k, l, hash(id, k)])} />

          {tab === 'overview' && <>
            <Kv rows={[['Webinar ID', <>{id}<Copy value={id} /></>, 'mh-mono'], ['Starts', d.webinar.startAt], ['Ends', d.webinar.endAt], ['Time zone', d.webinar.timezone]]} />
            <h3 className="mh-mt">Role links</h3>
            <div className="mh-table-wrap"><table className="mh-table">
              <thead><tr><th>Role</th><th>Link</th><th><span className="mh-sr-only">Copy</span></th></tr></thead>
              <tbody>{d.links.map((l: any) => (
                <tr key={l.role}><td><span className="mh-badge">{l.role}</span></td>
                  <td>{l.url ? <a className="mh-mono" href={l.url} target="_blank" rel="noopener">{l.url}</a> : <span className="mh-muted">{l.error || 'No link returned'}</span>}</td>
                  <td className="mh-actions">{l.url && <Copy value={l.url} />}</td></tr>
              ))}</tbody>
            </table></div>
            <Form className="mh-mt" confirm="Delete this webinar? Registrants lose their links." onValues={async () => {
              if (await act.run(() => client.webinars.deleteWebinar({ room: id }), 'Webinar deleted.')) window.location.hash = '#/webinars';
            }}><button className="mh-btn mh-btn-danger">Delete webinar</button></Form>
          </>}

          {tab === 'registration' && (
            <Form key={JSON.stringify(r)} className="mh-form" onValues={f => act.run(() => {
              const body: Record<string, any> = { room: id, ...W.registrationBody(f) };
              // A chosen banner is a File: the SDK then sends the request as multipart/form-data.
              if (f.banner instanceof Blob && f.banner.size) body.banner = f.banner;
              return sdkCall('updateRegistration', body);
            }, 'Registration saved.')}>
              <div className="mh-form-row">
                <div className="mh-field"><label htmlFor="r-mode">Registration</label><select className="mh-select" id="r-mode" name="mode" defaultValue={r.mode}>{MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                <div className="mh-field"><label htmlFor="r-url">External URL</label><input className="mh-input" id="r-url" name="external_url" type="url" defaultValue={r.external_url} placeholder="https://…" /></div>
                <div className="mh-field"><label htmlFor="r-cap">Capacity</label><input className="mh-input" id="r-cap" name="capacity" type="number" min={0} defaultValue={r.capacity} /><span className="mh-hint">Empty for no limit.</span></div>
                <div className="mh-field"><label htmlFor="r-close">Closes at</label><input className="mh-input" id="r-close" name="closes_at" type="datetime-local" defaultValue={r.closes_at} /></div>
              </div>
              <label className="mh-check"><input type="checkbox" name="open" value="1" defaultChecked={r.open} /> Registration open</label>
              <fieldset className="mh-fieldset"><legend>Fields</legend><div className="mh-form-row">
                {W.FIELD_KEYS.map(([k, l]) => <div className="mh-field" key={k}><label htmlFor={`r-f-${k}`}>{l}</label><select className="mh-select" id={`r-f-${k}`} name={`field_${k}`} defaultValue={r[`field_${k}`]}>{['off', 'optional', 'required'].map(o => <option key={o} value={o}>{o}</option>)}</select></div>)}
              </div></fieldset>
              <fieldset className="mh-fieldset"><legend>Custom questions</legend>
                {Array.from({ length: W.QUESTION_ROWS }, (_, i) => (
                  <div className="mh-form-row" key={i}>
                    <div className="mh-field"><label htmlFor={`r-q-${i}`}>Question {i + 1}</label><input className="mh-input" id={`r-q-${i}`} name={`q_label_${i}`} defaultValue={r[`q_label_${i}`]} /></div>
                    <div className="mh-field"><label htmlFor={`r-qt-${i}`}>Type</label><select className="mh-select" id={`r-qt-${i}`} name={`q_type_${i}`} defaultValue={r[`q_type_${i}`]}>{W.QUESTION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
                    <div className="mh-field"><label htmlFor={`r-qo-${i}`}>Options (select)</label><input className="mh-input" id={`r-qo-${i}`} name={`q_options_${i}`} defaultValue={r[`q_options_${i}`]} placeholder="Yes, No" /></div>
                    <label className="mh-check"><input type="checkbox" name={`q_required_${i}`} value="1" defaultChecked={r[`q_required_${i}`]} /> Required</label>
                  </div>
                ))}
              </fieldset>
              <div className="mh-field"><label htmlFor="r-hl">Highlights (one per line)</label><textarea className="mh-textarea" id="r-hl" name="highlights" rows={3} defaultValue={r.highlights} /></div>
              <div className="mh-checks">
                <label className="mh-check"><input type="checkbox" name="show_speakers" value="1" defaultChecked={r.show_speakers} /> Show speakers</label>
                <label className="mh-check"><input type="checkbox" name="show_host" value="1" defaultChecked={r.show_host} /> Show host</label>
                <label className="mh-check"><input type="checkbox" name="show_seats_left" value="1" defaultChecked={r.show_seats_left} /> Show seats left</label>
              </div>
              <fieldset className="mh-fieldset"><legend>Price</legend>
                <label className="mh-check"><input type="checkbox" name="free" value="1" defaultChecked={r.free} /> Free</label>
                <div className="mh-form-row mh-mt">
                  <div className="mh-field"><label htmlFor="r-amt">Amount</label><input className="mh-input" id="r-amt" name="price_amount" type="number" min={0} step="0.01" defaultValue={r.price_amount} /></div>
                  <div className="mh-field"><label htmlFor="r-cur">Currency</label><select className="mh-select" id="r-cur" name="price_currency" defaultValue={r.price_currency}>{['usd', 'eur', 'gbp', 'inr', 'aud', 'cad'].map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select></div>
                </div>
              </fieldset>
              <fieldset className="mh-fieldset"><legend>Reminders</legend><div className="mh-checks">
                {W.REMINDERS.map(([m, l]) => <label key={m} className="mh-check"><input type="checkbox" name="reminder" value={m} defaultChecked={r.reminders.includes(m)} /> {l}</label>)}
              </div></fieldset>
              <fieldset className="mh-fieldset"><legend>Banner</legend>
                {r.banner_url && <><p><img src={r.banner_url} alt="Current banner" style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 8 }} /></p>
                  <label className="mh-check"><input type="checkbox" name="remove_banner" value="1" /> Remove the banner</label></>}
                <div className="mh-field mh-mt"><label htmlFor="r-banner">Upload a banner</label><input className="mh-input" id="r-banner" name="banner" type="file" accept="image/*" /></div>
              </fieldset>
              <div className="mh-form-actions"><button className="mh-btn">Save registration</button></div>
            </Form>
          )}

          {tab === 'registrants' && <>
            <div className="mh-row mh-between mh-mb"><span className="mh-muted">{d.registrants.length} registrant(s)</span>
              <button type="button" className="mh-btn mh-btn-secondary mh-btn-sm" onClick={() => act.run(async () => {
                // The SDK returns the CSV as text; the browser saves it as a .csv file.
                download(`webinar-${id}-registrants.csv`, String(await sdkCall<string>('exportRegistrants', { room: id }) || ''));
              }, 'Registrants exported.')}>Export CSV</button></div>
            {d.registrant && (
              <div className="mh-card"><div className="mh-card-header"><h3>{d.registrant.name}</h3><a className="mh-btn mh-btn-sm mh-btn-secondary" href={hash(id, 'registrants')}>Close</a></div>
                <Kv rows={[['Email', d.registrant.email], ['Join link', d.registrant.joinUrl ? <><a className="mh-mono" href={d.registrant.joinUrl} target="_blank" rel="noopener">{d.registrant.joinUrl}</a><Copy value={d.registrant.joinUrl} /></> : '—']]} /></div>
            )}
            {!d.registrants.length ? <Empty heading="Nobody has registered yet" text="Add registrants below, or import a list." /> : (
              <Form confirm="Delete the selected registrants? They lose their join links." onValues={f => act.run(() => {
                const ids = arr(f.registrant_ids).map(x => num(x) || x);
                if (!ids.length) throw new Error('Select at least one registrant.');
                return sdkCall('deleteRegistrants', { room: id, registrant_ids: ids });
              }, 'Registrants deleted.')}>
                <div className="mh-table-wrap"><table className="mh-table">
                  <thead><tr><th><span className="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Registered</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
                  <tbody>{d.registrants.map((x: any) => (
                    <tr key={x.id}><td><input type="checkbox" name="registrant_ids" value={x.id} aria-label={`Select ${x.name}`} /></td><td>{x.name}</td><td>{x.email}</td><td>{x.at}</td>
                      <td className="mh-actions">
                        <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`${hash(id, 'registrants')}&registrant=${encodeURIComponent(x.id)}`}>View</a>{' '}
                        <button type="button" className="mh-btn mh-btn-sm mh-btn-ghost" onClick={() => act.run(() => sdkCall('resendRegistrantEmail', { room: id, registrant_id: num(x.id) || x.id }), 'Registration e-mail sent again.')}>Resend e-mail</button>{' '}
                        <button type="button" className="mh-btn mh-btn-sm mh-btn-ghost" onClick={async () => {
                          if (await window.MH.confirm(`Delete ${x.name}? They lose their join link.`)) act.run(() => sdkCall('deleteRegistrants', { room: id, registrant_id: num(x.id) || x.id }), 'Registrant deleted.');
                        }}>Delete</button>
                      </td></tr>
                  ))}</tbody>
                </table></div>
                <div className="mh-form-actions"><button className="mh-btn mh-btn-sm mh-btn-danger">Delete selected</button></div>
              </Form>
            )}
            <div className="mh-grid mh-grid-2 mh-mt">
              <Form className="mh-form mh-card" onValues={f => act.run(() => client.webinars.createRegistrant({ room: id, first_name: f.first_name, last_name: f.last_name, email: f.email }), 'Registrant added.')}>
                <h3>Add registrant</h3>
                <div className="mh-form-row">
                  <div className="mh-field"><label htmlFor="a-first">First name</label><input className="mh-input" id="a-first" name="first_name" required /></div>
                  <div className="mh-field"><label htmlFor="a-last">Last name</label><input className="mh-input" id="a-last" name="last_name" /></div>
                </div>
                <div className="mh-field"><label htmlFor="a-email">Email</label><input className="mh-input" id="a-email" name="email" type="email" required /></div>
                <div className="mh-form-actions"><button className="mh-btn">Add registrant</button></div>
              </Form>
              <Form className="mh-form mh-card" onValues={async f => {
                const body: Record<string, any> = { room: id };
                const rows = W.parseRegistrantsCsv(f.csv);
                if (rows.length) body.registrants = rows;
                if (f.contact_group_id) body.contact_group_id = num(f.contact_group_id) || f.contact_group_id;
                let summary = '';
                await act.run(async () => {
                  if (!rows.length && !f.contact_group_id) throw new Error('Paste rows with an email column, or choose a contact group.');
                  summary = W.importSummary(await sdkCall('importRegistrants', body));
                });
                if (summary) window.MH.toast(summary, 'success');
              }}>
                <h3>Import</h3>
                <div className="mh-field"><label htmlFor="imp-csv">CSV or pasted rows</label>
                  <textarea className="mh-textarea mh-mono" id="imp-csv" name="csv" rows={4} placeholder={'email,first_name,last_name\nada@example.com,Ada,Lovelace'} />
                  <span className="mh-hint">Or pick a file: <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) file.text().then(t => { (document.getElementById('imp-csv') as HTMLTextAreaElement).value = t; });
                  }} /></span>
                </div>
                <div className="mh-field"><label htmlFor="imp-group">Or a contact group</label>
                  <select className="mh-select" id="imp-group" name="contact_group_id"><option value="">None</option>{d.groups.map((g: any) => <option key={g.id} value={g.id}>{text(g.name)}</option>)}</select></div>
                <div className="mh-form-actions"><button className="mh-btn">Import</button></div>
              </Form>
            </div>
          </>}

          {tab === 'payments' && (!d.payments.length ? <Empty heading="No payments" text="Free webinars have no payments. Paid registrations appear here." /> : (
            <div className="mh-table-wrap"><table className="mh-table">
              <thead><tr><th>Name</th><th>Email</th><th>Amount</th><th>Gateway</th><th>Status</th><th>Paid at</th></tr></thead>
              <tbody>{d.payments.map((p: any, i: number) => <tr key={i}><td>{p.name}</td><td>{p.email}</td><td>{p.amount}</td><td>{p.gateway}</td><td><span className="mh-badge">{p.status}</span></td><td>{p.paidAt}</td></tr>)}</tbody>
            </table></div>
          ))}

          {tab === 'people' && (d.peopleNotice ? <div className="mh-alert mh-alert-info" role="status"><strong>Not deployed yet</strong>{d.peopleNotice}</div> : <>
            {!d.participants.length ? <Empty heading="No people yet" text="Add moderators, panelists, presenters and participants." /> : (
              <div className="mh-table-wrap"><table className="mh-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role and destination</th><th>Join link</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
                <tbody>{d.participants.map((p: any) => (
                  <tr key={p.id}><td>{p.name}</td><td>{p.email}</td>
                    <td><Form className="mh-row" onValues={f => act.run(() => people(sdkCall('updateParticipant', { room: id, participant_id: num(p.id) || p.id, role: f.role, initial_destination: f.initial_destination === 'backstage' ? 'backstage' : 'main' })), 'Person updated.')}>
                      <label className="mh-sr-only" htmlFor={`pr-${p.id}`}>Role</label><select className="mh-select" id={`pr-${p.id}`} name="role" defaultValue={p.role}>{W.ROLES.map(x => <option key={x}>{x}</option>)}</select>
                      <label className="mh-sr-only" htmlFor={`pd-${p.id}`}>Destination</label><select className="mh-select" id={`pd-${p.id}`} name="initial_destination" defaultValue={p.destination}><option>main</option><option>backstage</option></select>
                      <button className="mh-btn mh-btn-sm mh-btn-secondary">Change</button>
                    </Form></td>
                    <td>{p.joinUrl ? <button type="button" className="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy={p.joinUrl}>Copy link</button> : '—'}</td>
                    <td className="mh-actions"><Form confirm={`Remove ${p.name} from this webinar? They are told by e-mail.`} onValues={() => act.run(() => people(sdkCall('removeParticipant', { room: id, participant_id: num(p.id) || p.id, notify: 1 })), 'Person removed.')}>
                      <button className="mh-btn mh-btn-sm mh-btn-ghost">Remove</button></Form></td></tr>
                ))}</tbody>
              </table></div>
            )}
            <Form className="mh-form mh-mt" onValues={f => act.run(() => people(sdkCall('addParticipant', { room: id, ...W.participantBody(f) })), 'Person added.')}>
              <h3>Add a person</h3>
              <div className="mh-form-row">
                <div className="mh-field"><label htmlFor="np-name">Name</label><input className="mh-input" id="np-name" name="name" required /></div>
                <div className="mh-field"><label htmlFor="np-email">Email</label><input className="mh-input" id="np-email" name="email" type="email" /></div>
                <div className="mh-field"><label htmlFor="np-role">Role</label><select className="mh-select" id="np-role" name="role" defaultValue="panelist">{W.ROLES.map(x => <option key={x}>{x}</option>)}</select></div>
                <div className="mh-field"><label htmlFor="np-dest">Starts in</label><select className="mh-select" id="np-dest" name="initial_destination"><option>main</option><option>backstage</option></select></div>
              </div>
              <label className="mh-check"><input type="checkbox" name="notify" value="1" defaultChecked /> E-mail them their link</label>
              <div className="mh-form-actions"><button className="mh-btn">Add person</button></div>
            </Form>
          </>)}
        </section>
      )}
      <section className="mh-card">
        <div className="mh-card-header"><h2>Webinars</h2></div>
        {!s.token ? <NotConnected what="your webinars" /> : loading && !d ? <Loading /> : !d?.rows.length ? <Empty heading="No webinars yet" text={d?.plan ? '' : 'Schedule one below.'} /> : (
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Title</th><th>Starts</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>{d.rows.map((w: any, i: number) => <tr key={i}><td><strong>{w.title}</strong><br /><span className="mh-muted mh-mono">{w.id}</span></td><td>{w.startAt} <span className="mh-muted">{w.timezone}</span></td>
              <td className="mh-actions"><a className="mh-btn mh-btn-sm mh-btn-secondary" href={hash(w.id)}>Open</a></td></tr>)}</tbody>
          </table></div>
        )}
      </section>
      <section className="mh-card">
        <div className="mh-card-header"><h2>Schedule a webinar</h2></div>
        <Form className="mh-form" onValues={f => act.run(async () => {
          const names = arr(f.person_name), emails = arr(f.person_email), roles = arr(f.person_role);
          const ppl = names.map((n, i) => ({ name: n, email: emails[i] || '', role: roles[i] || 'participant' })).filter(p => p.name || p.email);
          const body: Record<string, any> = { title: f.title, topic: f.title, startAt: f.start_at, endAt: f.end_at, timezone: f.timezone || 'UTC', setup: { visitors: bool(f.visitors) }, people: ppl, ...W.scheduleRegistration(f) };
          if (f.video_url) Object.assign(body, { videoSource: 'url', videoUrl: f.video_url });
          const res: any = await client.webinars.scheduleWebinar(body as any);
          const created = first(res, ['room', 'meeting_id'], first(res?.data || {}, ['room', 'meeting_id'], ''));
          if (created) window.location.hash = hash(created);
        }, 'Webinar scheduled.')}>
          <div className="mh-field"><label htmlFor="w-title">Title</label><input className="mh-input" id="w-title" name="title" required placeholder="Product launch" /></div>
          <div className="mh-form-row">
            <div className="mh-field"><label htmlFor="w-start">Starts</label><input className="mh-input" id="w-start" name="start_at" type="datetime-local" required /></div>
            <div className="mh-field"><label htmlFor="w-end">Ends</label><input className="mh-input" id="w-end" name="end_at" type="datetime-local" required /></div>
            <div className="mh-field"><label htmlFor="w-tz">Time zone</label><select className="mh-select" id="w-tz" name="timezone" defaultValue={tz}>{timezones(null).map(z => <option key={z}>{z}</option>)}</select></div>
          </div>
          <label className="mh-check"><input type="checkbox" name="visitors" value="1" defaultChecked /> Audience (viewers watch, panelists can promote them)</label>
          <fieldset className="mh-fieldset"><legend>People</legend>
            {[0, 1, 2].map(i => (
              <div className="mh-form-row" key={i}>
                <div className="mh-field"><label htmlFor={`p-name-${i}`}>Name</label><input className="mh-input" id={`p-name-${i}`} name="person_name" /></div>
                <div className="mh-field"><label htmlFor={`p-email-${i}`}>Email</label><input className="mh-input" id={`p-email-${i}`} name="person_email" type="email" /></div>
                <div className="mh-field"><label htmlFor={`p-role-${i}`}>Role</label><select className="mh-select" id={`p-role-${i}`} name="person_role" defaultValue={i === 0 ? 'moderator' : 'panelist'}>{W.ROLES.map(x => <option key={x}>{x}</option>)}</select></div>
              </div>
            ))}
          </fieldset>
          <fieldset className="mh-fieldset"><legend>Registration</legend><div className="mh-form-row">
            <div className="mh-field"><label htmlFor="w-reg">Registration</label><select className="mh-select" id="w-reg" name="registration_mode">{MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div className="mh-field"><label htmlFor="w-cap">Capacity</label><input className="mh-input" id="w-cap" name="registration_capacity" type="number" min={0} placeholder="No limit" /></div>
            <div className="mh-field"><label htmlFor="w-regurl">External URL</label><input className="mh-input" id="w-regurl" name="registration_url" type="url" placeholder="https://…" /></div>
          </div></fieldset>
          <div className="mh-field"><label htmlFor="w-video">Pre-recorded video URL (optional)</label><input className="mh-input" id="w-video" name="video_url" type="url" placeholder="https://…/video.mp4" /></div>
          <label className="mh-check"><input type="checkbox" name="notify" value="1" /> Notify people (e-mail their role links)</label>
          <div className="mh-form-actions"><button className="mh-btn" disabled={!s.token}>Schedule webinar</button></div>
        </Form>
      </section>
    </Page>
  );
}
