import { client } from '../backend';
import { Empty, Form, Kv, Loading, NotConnected, Page, settled, useAction, useLoad, useSession } from '../ui';
import { bool, first, listFrom, num, objFrom, text } from '../util';

export function Subscription() {
  const s = useSession();
  const { data, error, reload } = useLoad(async () => {
    if (!s.token) return null;
    const [sub, feat, list, refund] = await Promise.all([settled(client.subscriptions.mySubscription()), settled(client.account.getCurrentSubscriptionFeatures()),
      settled(client.subscriptions.listUserSubscriptions()), settled(client.subscriptions.refundPreview())]);
    const p = objFrom(sub.data, ['subscription', 'data']);
    const f: any = feat.data || {};
    const fd = f.features || f.data?.features || f.data || {};
    return {
      error: sub.error || feat.error || list.error,
      plan: { name: text(first(p, ['plan_name', 'name', 'plan'], null)), status: text(first(p, ['status', 'subscription_status'], null)), licences: text(first(p, ['quantity', 'licence_quantity', 'licenses', 'total_licenses'], null)),
        renews: text(first(p, ['next_billing_date', 'renews_at', 'end_date', 'expiry_date'], null)), price: text(first(p, ['price', 'amount'], null)), id: text(first(p, ['subscription_id', 'id'], null)) },
      features: (Array.isArray(fd) ? fd.map((x: any) => [text(x.name || x.feature || x), text(x.value !== undefined ? x.value : 'Included')])
        : Object.entries(fd).filter(([, v]) => typeof v !== 'object').map(([k, v]) => [k.replace(/_/g, ' '), text(v)])) as [string, string][],
      subs: listFrom(list.data, ['subscriptions', 'user_subscriptions']),
      refund: refund.data || null
    };
  }, [s.token]);
  const act = useAction(reload);
  const methods = ['subscriptions.mySubscription', 'account.getCurrentSubscriptionFeatures', 'subscriptions.listUserSubscriptions', 'subscriptions.refundPreview', 'subscriptions.updateLicenceQuantity',
    'subscriptions.pauseSubscription', 'subscriptions.resumeSubscription', 'subscriptions.cancelSubscription', 'subscriptions.cancelScheduledChange', 'subscriptions.switchSubscription'];
  return (
    <Page title="Subscription" subtitle="Your plan, licences and billing." methods={methods} errors={[act.error, error, data?.error]} notice={act.notice}>
      {!s.token ? <section className="mh-card"><NotConnected what="your subscription" /></section> : !data ? <Loading /> : <>
        <div className="mh-alert mh-alert-warning" role="note"><strong>These actions change real billing</strong>Each one asks first and says what happens.</div>
        <div className="mh-grid mh-grid-2">
          <section className="mh-card">
            <div className="mh-card-header"><h2>{data.plan.name}</h2><span className="mh-badge">{data.plan.status}</span></div>
            <Kv rows={[['Subscription ID', data.plan.id, 'mh-mono'], ['Licences', data.plan.licences], ['Renews', data.plan.renews], ['Price', data.plan.price]]} />
            <h3 className="mh-mt">Features</h3>
            {data.features.length ? <Kv rows={data.features} /> : <p className="mh-muted">No feature list returned.</p>}
            {data.refund && <details className="mh-mt"><summary>Refund preview</summary><pre className="mh-code">{JSON.stringify(data.refund, null, 2)}</pre></details>}
          </section>
          <section className="mh-card">
            <div className="mh-card-header"><h2>Change</h2></div>
            <Form className="mh-row" confirm="Change the licence quantity? Your next invoice is prorated." onValues={v => act.run(() => client.subscriptions.updateLicenceQuantity({ qty: num(v.qty, 1) }), 'Licence quantity updated.')}>
              <label htmlFor="s-qty">Licences</label><input className="mh-input" id="s-qty" name="qty" type="number" min={1} defaultValue={num(data.plan.licences, 1) || 1} style={{ maxWidth: '7rem' }} />
              <button className="mh-btn mh-btn-secondary">Update licences</button>
            </Form>
            <Form className="mh-row mh-mt" confirm="Pause billing? Meetings stop working until you resume." onValues={v => act.run(() => client.subscriptions.pauseSubscription({ months: num(v.months, 1) }), 'Subscription paused.')}>
              <label htmlFor="s-months">Pause for</label>
              <select className="mh-select" id="s-months" name="months" style={{ maxWidth: '9rem' }}><option value="1">1 month</option><option value="2">2 months</option><option value="3">3 months</option></select>
              <button className="mh-btn mh-btn-secondary">Pause</button>
            </Form>
            <div className="mh-row mh-mt">
              <Form confirm="Resume the subscription? Billing starts again today." onValues={() => act.run(() => client.subscriptions.resumeSubscription(), 'Subscription resumed.')}><button className="mh-btn mh-btn-secondary">Resume</button></Form>
              <Form confirm="Cancel the scheduled plan change? Your current plan continues." onValues={() => act.run(() => client.subscriptions.cancelScheduledChange(), 'Scheduled change cancelled.')}><button className="mh-btn mh-btn-secondary">Cancel scheduled change</button></Form>
              <Form confirm="Cancel the subscription at the end of the current term? You keep access until then." onValues={() => act.run(() => client.subscriptions.cancelSubscription({ cancel_type: 'end_of_term' }), 'Subscription cancelled.')}><button className="mh-btn mh-btn-danger">Cancel subscription</button></Form>
            </div>
            {data.subs.length > 1 && (
              <Form className="mh-row mh-mt" confirm="Switch the active subscription? Pages show the other subscription's data." onValues={v => act.run(() => client.subscriptions.switchSubscription({ subscription_id: num(v.subscription_id) || v.subscription_id }), 'Switched subscription.')}>
                <label htmlFor="s-switch">Switch to</label>
                <select className="mh-select" id="s-switch" name="subscription_id">{data.subs.map((x, i) => <option key={i} value={first(x, ['subscription_id', 'id'], '')}>{text(first(x, ['plan_name', 'name'], null))}{x.status ? ` (${x.status})` : ''}</option>)}</select>
                <button className="mh-btn mh-btn-secondary">Switch</button>
              </Form>
            )}
          </section>
        </div>
      </>}
    </Page>
  );
}

export function Notifications() {
  const s = useSession();
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token) return [];
    return listFrom(await client.notifications.notificationCentre({ limit: 50, page: 1 }), ['notifications']);
  }, [s.token]);
  const act = useAction(reload);
  const rows = data || [];
  const isUnread = (n: any) => !bool(first(n, ['is_read', 'read'], 0));
  const unread = rows.filter(isUnread).length;
  const markRead = (ids: number[]) => act.run(() => client.notifications.markNotificationsRead({ ids, all: ids.length ? 0 : 1 }), 'Marked as read.');
  return (
    <Page title="Notifications" subtitle="What Meet Hour has told you." errors={[act.error, error]} notice={act.notice}
      methods={['notifications.notificationCentre', 'notifications.markNotificationsRead', 'notifications.saveNotificationSettings']}>
      <div className="mh-grid mh-grid-2">
        <section className="mh-card">
          <div className="mh-card-header"><h2>Inbox {unread > 0 && <span className="mh-badge mh-badge-warning">{unread} unread</span>}</h2>
            <button className="mh-btn mh-btn-sm mh-btn-secondary" disabled={!s.token || !unread} onClick={() => markRead([])}>Mark all read</button>
          </div>
          {!s.token ? <NotConnected what="notifications" /> : loading ? <Loading /> : !rows.length ? <Empty heading="Nothing new" text="Meet Hour tells you here about meetings, recordings and billing." /> : rows.map((n, i) => {
            const body = text(first(n, ['message', 'body', 'description'], null), '');
            return (
              <div className="mh-card" key={n.id || i}>
                <div className="mh-row mh-between"><strong>{text(first(n, ['title', 'subject', 'type'], null))}</strong>{isUnread(n) && <span className="mh-badge mh-badge-warning">Unread</span>}</div>
                {body && <p>{body}</p>}
                <div className="mh-row mh-between"><span className="mh-muted">{text(first(n, ['created_at', 'date'], null))}</span>
                  {isUnread(n) && <button className="mh-btn mh-btn-sm mh-btn-ghost" onClick={() => markRead([num(n.id)])}>Mark read</button>}</div>
              </div>
            );
          })}
        </section>
        <section className="mh-card">
          <div className="mh-card-header"><h2>Settings</h2></div>
          <Form className="mh-form" onValues={v => act.run(() => client.notifications.saveNotificationSettings({
            email_notification: bool(v.email_notification) ? 1 : 0, sms_notification: bool(v.sms_notification) ? 1 : 0,
            push_notification: bool(v.push_notification) ? 1 : 0, participant_notify_email: bool(v.participant_notify_email) ? 1 : 0
          }), 'Notification settings saved.')}>
            <label className="mh-check"><input type="checkbox" name="email_notification" value="1" defaultChecked /> Email notifications</label>
            <label className="mh-check"><input type="checkbox" name="push_notification" value="1" defaultChecked /> Push notifications</label>
            <label className="mh-check"><input type="checkbox" name="sms_notification" value="1" /> SMS notifications</label>
            <label className="mh-check"><input type="checkbox" name="participant_notify_email" value="1" defaultChecked /> Email me when participants join</label>
            <div className="mh-form-actions"><button className="mh-btn" disabled={!s.token}>Save settings</button></div>
          </Form>
        </section>
      </div>
    </Page>
  );
}
