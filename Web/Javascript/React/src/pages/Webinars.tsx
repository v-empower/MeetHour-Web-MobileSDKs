import { client } from '../backend';
import { Copy, Empty, Form, Kv, Loading, NotConnected, Page, settled, useAction, useLoad, useSession } from '../ui';
import { WEBINAR_ROLES, arr, bool, browserTz, first, listFrom, objFrom, planMessage, text, timezones } from '../util';

export function Webinars({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const room = params.room || '';
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token) return null;
    const list = await settled(client.webinars.listWebinars());
    const plan = planMessage(list.error);
    const out = { plan, error: plan ? undefined : list.error, rows: listFrom(list.data, ['schedules', 'webinars', 'meetings', 'items']), webinar: null as any, registrants: [] as any[], links: [] as any[] };
    if (!room) return out;
    const [view, regs, ...tokens] = await Promise.all([settled(client.webinars.viewWebinar({ room })), settled(client.webinars.listRegistrants({ room, limit: 50, offset: 0 })),
      ...WEBINAR_ROLES.map(role => settled(client.webinars.webinarToken({ room, role, name: role === 'visitor' ? 'Audience' : `Example ${role}` })))]);
    const w = objFrom(view.data, ['webinar', 'data']);
    out.error = out.error || view.error || regs.error;
    out.webinar = { title: text(first(w, ['title', 'topic'], null)), startAt: text(first(w, ['startAt', 'start_time'], null)), endAt: text(first(w, ['endAt', 'end_time'], null)), timezone: text(w.timezone) };
    out.registrants = listFrom(regs.data, ['registrants']);
    out.links = WEBINAR_ROLES.map((role, i) => {
      const td: any = tokens[i].data || {};
      return { role, url: first(td, ['url', 'join_url', 'link'], first(td.data || {}, ['url', 'join_url', 'link'], '')), error: tokens[i].error?.message || '' };
    });
    return out;
  }, [s.token, room]);
  const act = useAction(reload);
  const tz = browserTz();
  return (
    <Page title="Webinars" subtitle="Webinars with registration, panelists and an audience." errors={[act.error, error, data?.error]} notice={act.notice}
      methods={['webinars.listWebinars', 'webinars.scheduleWebinar', 'webinars.viewWebinar', 'webinars.deleteWebinar', 'webinars.webinarToken', 'webinars.createRegistrant', 'webinars.listRegistrants']}>
      {data?.plan && <div className="mh-alert mh-alert-warning" role="status"><strong>Webinars need the Webinar plan</strong>{data.plan} <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div>}
      {data?.webinar && (
        <section className="mh-card">
          <div className="mh-card-header"><h2>{data.webinar.title}</h2><a className="mh-btn mh-btn-sm mh-btn-secondary" href="#/webinars">All webinars</a></div>
          <Kv rows={[['Room', room, 'mh-mono'], ['Starts', data.webinar.startAt], ['Ends', data.webinar.endAt], ['Time zone', data.webinar.timezone]]} />
          <h3 className="mh-mt">Role links</h3>
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Role</th><th>Link</th><th><span className="mh-sr-only">Copy</span></th></tr></thead>
            <tbody>{data.links.map(l => (
              <tr key={l.role}><td><span className="mh-badge">{l.role}</span></td>
                <td>{l.url ? <a className="mh-mono" href={l.url} target="_blank" rel="noopener">{l.url}</a> : <span className="mh-muted">{l.error || 'No link returned'}</span>}</td>
                <td className="mh-actions">{l.url && <Copy value={l.url} />}</td></tr>
            ))}</tbody>
          </table></div>
          <h3 className="mh-mt">Registrants</h3>
          {!data.registrants.length ? <p className="mh-muted">Nobody has registered yet.</p> : (
            <div className="mh-table-wrap"><table className="mh-table"><thead><tr><th>Name</th><th>Email</th><th>Registered</th></tr></thead>
              <tbody>{data.registrants.map((r, i) => <tr key={i}><td>{[r.first_name, r.last_name].filter(Boolean).join(' ') || text(r.name)}</td><td>{text(r.email, '')}</td><td>{text(first(r, ['registered_at', 'created_at'], null))}</td></tr>)}</tbody></table></div>
          )}
          <Form className="mh-form mh-mt" onValues={v => act.run(() => client.webinars.createRegistrant({ room, first_name: v.first_name, last_name: v.last_name, email: v.email }), 'Registrant added.')}>
            <h3>Add registrant</h3>
            <div className="mh-form-row">
              <div className="mh-field"><label htmlFor="r-first">First name</label><input className="mh-input" id="r-first" name="first_name" required /></div>
              <div className="mh-field"><label htmlFor="r-last">Last name</label><input className="mh-input" id="r-last" name="last_name" /></div>
              <div className="mh-field"><label htmlFor="r-email">Email</label><input className="mh-input" id="r-email" name="email" type="email" required /></div>
            </div>
            <div className="mh-form-actions"><button className="mh-btn">Add registrant</button></div>
          </Form>
          <Form className="mh-mt" confirm="Delete this webinar? Registrants lose their links." onValues={async () => {
            if (await act.run(() => client.webinars.deleteWebinar({ room }), 'Webinar deleted.')) window.location.hash = '#/webinars';
          }}><button className="mh-btn mh-btn-danger">Delete webinar</button></Form>
        </section>
      )}
      <section className="mh-card">
        <div className="mh-card-header"><h2>Webinars</h2></div>
        {!s.token ? <NotConnected what="your webinars" /> : loading ? <Loading /> : !data?.rows.length ? <Empty heading="No webinars yet" text={data?.plan ? '' : 'Schedule one below.'} /> : (
          <div className="mh-table-wrap"><table className="mh-table">
            <thead><tr><th>Title</th><th>Starts</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
            <tbody>{data.rows.map((w, i) => {
              const r = text(first(w, ['room', 'meeting_id'], null), '');
              return <tr key={i}><td><strong>{text(first(w, ['title', 'topic'], null))}</strong><br /><span className="mh-muted mh-mono">{r}</span></td><td>{text(first(w, ['startAt', 'start_time', 'start_at'], null))} <span className="mh-muted">{text(w.timezone, '')}</span></td>
                <td className="mh-actions"><a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/webinars?room=${encodeURIComponent(r)}`}>Open</a></td></tr>;
            })}</tbody>
          </table></div>
        )}
      </section>
      <section className="mh-card">
        <div className="mh-card-header"><h2>Schedule a webinar</h2></div>
        <Form className="mh-form" onValues={v => act.run(async () => {
          const names = arr(v.person_name), emails = arr(v.person_email), roles = arr(v.person_role);
          const people = names.map((n, i) => ({ name: n, email: emails[i] || '', role: roles[i] || 'participant' })).filter(p => p.name || p.email);
          const body: Record<string, any> = { title: v.title, topic: v.title, startAt: v.start_at, endAt: v.end_at, timezone: v.timezone || 'UTC', setup: { visitors: bool(v.visitors) }, people };
          if (v.video_url) Object.assign(body, { videoSource: 'url', videoUrl: v.video_url });
          const r: any = await client.webinars.scheduleWebinar(body as any);
          const newRoom = first(r, ['room'], first(r?.data || {}, ['room', 'meeting_id'], ''));
          if (newRoom) window.location.hash = `#/webinars?room=${encodeURIComponent(newRoom)}`;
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
                <div className="mh-field"><label htmlFor={`p-role-${i}`}>Role</label><select className="mh-select" id={`p-role-${i}`} name="person_role" defaultValue={i === 0 ? 'moderator' : 'panelist'}>{WEBINAR_ROLES.map(r => <option key={r}>{r}</option>)}</select></div>
              </div>
            ))}
          </fieldset>
          <div className="mh-field"><label htmlFor="w-video">Pre-recorded video URL (optional)</label><input className="mh-input" id="w-video" name="video_url" type="url" placeholder="https://…/video.mp4" /></div>
          <div className="mh-form-actions"><button className="mh-btn" disabled={!s.token}>Schedule webinar</button></div>
        </Form>
      </section>
    </Page>
  );
}
