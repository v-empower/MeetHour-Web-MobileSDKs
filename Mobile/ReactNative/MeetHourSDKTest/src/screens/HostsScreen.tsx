import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {
  Card,
  CardTitle,
  Choice,
  ConnectFirst,
  Empty,
  Field,
  LinkButton,
  Loading,
  Notice,
  Page,
  Row,
  SwitchRow,
  bool,
  confirm,
  first,
  objFrom,
  text,
  layout,
} from '../components/ui';
import {describeError, listFrom, run, useSession} from '../services/session';
import styles from '../styles/styles';

/** What a host may do (the optional fields of `hosts.saveHostPermissions`). */
export const HOST_PERMISSIONS: [string, string][] = [
  ['create_contact', 'Create contacts'],
  ['get_own_contacts', 'See own contacts'],
  ['get_all_contacts', 'See all contacts'],
  ['get_own_recordings', 'See own recordings'],
  ['get_all_recordings', 'See all recordings'],
  ['get_own_analytics', 'See own analytics'],
  ['get_all_analytics', 'See all analytics'],
  ['get_own_invoice', 'See own invoices'],
  ['get_all_invoices', 'See all invoices'],
  ['config_settings', 'Meeting settings'],
  ['ui_settings', 'UI settings'],
  ['theme_settings', 'Theme settings'],
  ['developer_settings', 'Developer settings'],
];

const contactName = (c: any) =>
  [first(c, ['firstname', 'first_name'], ''), first(c, ['lastname', 'last_name'], '')].join(' ').trim() ||
  text(c?.name ?? c?.email);

const hostId = (h: any) => first(h, ['host_id', 'id'], '');

/** Hosts: licensed hosts on the subscription, add from contacts, permissions per host. */
export default function HostsScreen() {
  const {connected} = useSession();
  const [hosts, setHosts] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [subscriptionId, setSubscriptionId] = useState('');
  const [contactId, setContactId] = useState<number | string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();
  const [selected, setSelected] = useState<any>();
  const [granted, setGranted] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setHosts(listFrom(await run('hosts.listHosts', {}, c => c.hosts.listHosts()), ['hosts']));
      const params = {limit: 100, page: 1, exclude_hosts: 1};
      const list = listFrom(await run('contacts.listContacts', params, c => c.contacts.listContacts(params)), ['contacts']);
      setContacts(list);
      setContactId(previous => previous || (list[0]?.id ?? ''));
      // The subscription the host's licence comes from.
      try {
        const sub = await run('subscriptions.mySubscription', {}, c => c.subscriptions.mySubscription());
        setSubscriptionId(text(first(objFrom(sub, ['subscription', 'data']), ['subscription_id', 'id'], ''), ''));
      } catch {
        // Can be typed in instead.
      }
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

  const openPermissions = async (host: any) => {
    setSelected(host);
    setInfo(undefined);
    const params = {host_id: Number(hostId(host)) || hostId(host)};
    try {
      const response = await run('hosts.getHostPermissions', params, c => c.hosts.getHostPermissions(params));
      const p = objFrom(response, ['permissions', 'host_permissions', 'data']);
      setGranted(Object.fromEntries(HOST_PERMISSIONS.map(([key]) => [key, bool(p[key])])));
    } catch (e) {
      setError(describeError(e));
    }
  };

  const savePermissions = async () => {
    const params = {
      host_id: Number(hostId(selected)) || hostId(selected),
      ...Object.fromEntries(HOST_PERMISSIONS.map(([key]) => [key, granted[key] ? 1 : 0])),
    };
    setSaving(true);
    try {
      await run('hosts.saveHostPermissions', params, c => c.hosts.saveHostPermissions(params));
      setInfo('Permissions saved.');
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSaving(false);
    }
  };

  const add = async () => {
    const params = {subscription_id: Number(subscriptionId) || subscriptionId, usercontact_id: Number(contactId)};
    try {
      await run('hosts.addHost', params, c => c.hosts.addHost(params));
      setInfo('Host added.');
      await load();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const remove = async (host: any) => {
    if (!(await confirm('Remove host?', `Removes ${contactName(host)} as a host. The licence becomes free.`, 'Remove'))) {
      return;
    }
    const params = {host_id: Number(hostId(host)) || hostId(host)};
    try {
      await run('hosts.deleteHost', params, c => c.hosts.deleteHost(params));
      setSelected(undefined);
      await load();
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <Page
      title="Hosts"
      subtitle="Licensed hosts on your subscription and what they may do."
      sdkMethods={[
        'hosts.listHosts',
        'hosts.addHost',
        'hosts.deleteHost',
        'hosts.getHostPermissions',
        'hosts.saveHostPermissions',
        'contacts.listContacts',
        'subscriptions.mySubscription',
      ]}
      onRefresh={connected ? load : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          {error ? <Notice message={error} /> : null}
          {info ? <Notice kind="success" message={info} /> : null}
          <Card flush>
            <View style={layout.cardHead}>
              <CardTitle>Hosts</CardTitle>
            </View>
            {loading && hosts.length === 0 ? <Loading /> : null}
            {!loading && hosts.length === 0 ? <Empty message="No hosts yet. Hosts are contacts with a licence." /> : null}
            {hosts.map(host => (
              <Row
                key={String(hostId(host))}
                title={contactName(host)}
                subtitle={text(host.email, '')}
                onPress={() => openPermissions(host)}
                right={<LinkButton title="Remove" danger onPress={() => remove(host)} />}
              />
            ))}
          </Card>
          {selected ? (
            <Card>
              <CardTitle>Permissions · {contactName(selected)}</CardTitle>
              {HOST_PERMISSIONS.map(([key, label]) => (
                <SwitchRow
                  key={key}
                  label={label}
                  value={!!granted[key]}
                  onValueChange={v => setGranted(previous => ({...previous, [key]: v}))}
                />
              ))}
              <ButtonComponent title="Save permissions" isLoading={saving} onPress={savePermissions} />
            </Card>
          ) : null}
          <Card>
            <CardTitle>Add a host from contacts</CardTitle>
            {contacts.length === 0 ? (
              <Text style={styles.cardSubtitle}>Add a contact first (More › Contacts).</Text>
            ) : (
              <Choice
                label="Contact"
                options={contacts.slice(0, 20).map(c => ({value: c.id, label: contactName(c)}))}
                value={contactId}
                onChange={setContactId}
              />
            )}
            <Field label="Subscription ID" value={subscriptionId} onChangeText={setSubscriptionId} keyboardType="number-pad" />
            <ButtonComponent title="Add host" disabled={!contactId || !subscriptionId} onPress={add} />
          </Card>
        </>
      )}
    </Page>
  );
}
