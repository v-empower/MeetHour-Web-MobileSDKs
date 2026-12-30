import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {
  Badge,
  Card,
  CardTitle,
  Choice,
  Code,
  ConnectFirst,
  Field,
  KeyValue,
  Loading,
  Notice,
  Page,
  confirm,
  first,
  objFrom,
  text,
  layout,
} from '../components/ui';
import {describeError, listFrom, run, useSession} from '../services/session';
import styles from '../styles/styles';

type Plan = {name: string; status: string; licences: string; renews: string; price: string; id: string};

function planOf(response: any): Plan {
  const p = objFrom(response, ['subscription', 'data']);
  return {
    name: text(first(p, ['plan_name', 'name', 'plan'])),
    status: text(first(p, ['status', 'subscription_status']), ''),
    licences: text(first(p, ['quantity', 'licence_quantity', 'licenses', 'total_licenses'])),
    renews: text(first(p, ['next_billing_date', 'renews_at', 'end_date', 'expiry_date'])),
    price: text(first(p, ['price', 'amount'])),
    id: text(first(p, ['subscription_id', 'id'])),
  };
}

function featuresOf(response: any): [string, string][] {
  const f = response || {};
  const fd = f.features || f.data?.features || f.data || {};
  if (Array.isArray(fd)) {
    return fd.map((x: any) => [text(x?.name ?? x?.feature ?? x), text(x?.value !== undefined ? x.value : 'Included')]);
  }
  return Object.entries(fd)
    .filter(([, v]) => typeof v !== 'object')
    .map(([k, v]) => [k.replace(/_/g, ' '), text(v)]);
}

const statusKind = (s: string) => (/active|trial/i.test(s) ? 'success' : /pause|past|cancel/i.test(s) ? 'warning' : 'muted');

/** Subscription: plan, features, licences and billing actions, each behind a confirm that says what happens. */
export default function SubscriptionScreen() {
  const {connected} = useSession();
  const [plan, setPlan] = useState<Plan>();
  const [features, setFeatures] = useState<[string, string][]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [refund, setRefund] = useState<unknown>();
  const [qty, setQty] = useState('1');
  const [months, setMonths] = useState(1);
  const [switchTo, setSwitchTo] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const p = planOf(await run('subscriptions.mySubscription', {}, c => c.subscriptions.mySubscription()));
      setPlan(p);
      setQty(String(Number(p.licences) || 1));
      setFeatures(
        featuresOf(await run('account.getCurrentSubscriptionFeatures', {}, c => c.account.getCurrentSubscriptionFeatures())),
      );
      const subs = listFrom(
        await run('subscriptions.listUserSubscriptions', {}, c => c.subscriptions.listUserSubscriptions()),
        ['subscriptions', 'user_subscriptions'],
      );
      setSubscriptions(subs);
      setSwitchTo(previous => previous || text(first(subs[0], ['subscription_id', 'id'], ''), ''));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (connected) {
      load();
    }
  }, [connected, load]);

  /** Asks first (billing changes are real), then runs the call and reloads. */
  const act = async (title: string, message: string, label: string, done: string, call: () => Promise<unknown>) => {
    if (!(await confirm(title, message, label))) {
      return;
    }
    setError(undefined);
    setInfo(undefined);
    try {
      await call();
      setInfo(done);
      await load();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const previewRefund = async () => {
    try {
      setRefund(await run('subscriptions.refundPreview', {}, c => c.subscriptions.refundPreview()));
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <Page
      title="Subscription"
      subtitle="Your plan, licences and billing."
      sdkMethods={[
        'subscriptions.mySubscription',
        'account.getCurrentSubscriptionFeatures',
        'subscriptions.listUserSubscriptions',
        'subscriptions.refundPreview',
        'subscriptions.updateLicenceQuantity',
        'subscriptions.pauseSubscription',
        'subscriptions.resumeSubscription',
        'subscriptions.cancelSubscription',
        'subscriptions.cancelScheduledChange',
        'subscriptions.switchSubscription',
      ]}
      onRefresh={connected ? load : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          <Notice kind="warning" message="These actions change real billing. Each one asks first and says what happens." />
          {error ? <Notice message={error} /> : null}
          {info ? <Notice kind="success" message={info} /> : null}
          {loading && !plan ? <Loading /> : null}
          {plan ? (
            <Card>
              <View style={layout.row}>
                <View style={layout.flex}>
                  <CardTitle>{plan.name}</CardTitle>
                </View>
                {plan.status ? <Badge label={plan.status} kind={statusKind(plan.status)} /> : null}
              </View>
              <KeyValue
                rows={[
                  ['Subscription ID', plan.id],
                  ['Licences', plan.licences],
                  ['Renews', plan.renews],
                  ['Price', plan.price],
                ]}
              />
              <Text style={styles.label}>Features</Text>
              {features.length ? (
                <KeyValue rows={features} />
              ) : (
                <Text style={styles.cardSubtitle}>No feature list returned.</Text>
              )}
              <ButtonComponent title="Refund preview" variant="ghost" onPress={previewRefund} />
              {refund ? <Code value={refund} /> : null}
            </Card>
          ) : null}
          <Card>
            <CardTitle>Licences</CardTitle>
            <Field label="Licences" value={qty} onChangeText={setQty} keyboardType="number-pad" />
            <ButtonComponent
              title="Update licences"
              variant="secondary"
              onPress={() =>
                act(
                  'Change licences?',
                  `Sets the licence quantity to ${Number(qty) || 1}. Your next invoice is prorated.`,
                  'Update',
                  'Licence quantity updated.',
                  () => {
                    const params = {qty: Number(qty) || 1};
                    return run('subscriptions.updateLicenceQuantity', params, c => c.subscriptions.updateLicenceQuantity(params));
                  },
                )
              }
            />
          </Card>
          <Card>
            <CardTitle>Pause, resume or cancel</CardTitle>
            <Choice
              label="Pause for"
              options={[1, 2, 3].map(m => ({value: m, label: `${m} month${m > 1 ? 's' : ''}`}))}
              value={months}
              onChange={setMonths}
            />
            <ButtonComponent
              title="Pause"
              variant="secondary"
              onPress={() =>
                act(
                  'Pause billing?',
                  `Pauses the subscription for ${months} month${months > 1 ? 's' : ''}. Meetings stop working until you resume.`,
                  'Pause',
                  'Subscription paused.',
                  () => {
                    const params = {months};
                    return run('subscriptions.pauseSubscription', params, c => c.subscriptions.pauseSubscription(params));
                  },
                )
              }
            />
            <ButtonComponent
              title="Resume"
              variant="secondary"
              onPress={() =>
                act('Resume the subscription?', 'Billing starts again today.', 'Resume', 'Subscription resumed.', () =>
                  run('subscriptions.resumeSubscription', {}, c => c.subscriptions.resumeSubscription()),
                )
              }
            />
            <ButtonComponent
              title="Cancel scheduled change"
              variant="secondary"
              onPress={() =>
                act(
                  'Cancel the scheduled change?',
                  'The plan change you scheduled is dropped. Your current plan continues.',
                  'Cancel change',
                  'Scheduled change cancelled.',
                  () => run('subscriptions.cancelScheduledChange', {}, c => c.subscriptions.cancelScheduledChange()),
                )
              }
            />
            <ButtonComponent
              title="Cancel subscription"
              variant="danger"
              onPress={() =>
                act(
                  'Cancel the subscription?',
                  'Cancels at the end of the current term. You keep access until then.',
                  'Cancel subscription',
                  'Subscription cancelled.',
                  () => {
                    const params = {cancel_type: 'end_of_term'};
                    return run('subscriptions.cancelSubscription', params, c => c.subscriptions.cancelSubscription(params));
                  },
                )
              }
            />
          </Card>
          {subscriptions.length > 1 ? (
            <Card>
              <CardTitle>Switch subscription</CardTitle>
              <Choice
                options={subscriptions.map(x => ({
                  value: text(first(x, ['subscription_id', 'id'], ''), ''),
                  label: `${text(first(x, ['plan_name', 'name']))}${x.status ? ` (${x.status})` : ''}`,
                }))}
                value={switchTo}
                onChange={setSwitchTo}
              />
              <ButtonComponent
                title="Switch"
                variant="secondary"
                onPress={() =>
                  act(
                    'Switch subscription?',
                    `Makes subscription ${switchTo} the active one. Pages then show its data.`,
                    'Switch',
                    'Switched subscription.',
                    () => {
                      const params = {subscription_id: Number(switchTo) || switchTo};
                      return run('subscriptions.switchSubscription', params, c => c.subscriptions.switchSubscription(params));
                    },
                  )
                }
              />
            </Card>
          ) : null}
        </>
      )}
    </Page>
  );
}
