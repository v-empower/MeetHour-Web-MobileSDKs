import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {
  Badge,
  Card,
  CardTitle,
  ConnectFirst,
  Empty,
  LinkButton,
  Loading,
  Notice,
  Page,
  SwitchRow,
  bool,
  first,
  text,
  layout,
} from '../components/ui';
import {describeError, listFrom, run, useSession} from '../services/session';
import styles from '../styles/styles';

const isUnread = (n: any) => !bool(first(n, ['is_read', 'read'], 0));

const SETTINGS: [string, string][] = [
  ['email_notification', 'Email notifications'],
  ['push_notification', 'Push notifications'],
  ['sms_notification', 'SMS notifications'],
  ['participant_notify_email', 'Email me when participants join'],
];

/** Notifications: inbox with unread badges, mark read, and notification settings. */
export default function NotificationsScreen() {
  const {connected} = useSession();
  const [rows, setRows] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, boolean>>({
    email_notification: true,
    push_notification: true,
    sms_notification: false,
    participant_notify_email: true,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const params = {limit: 50, page: 1};
      setRows(listFrom(await run('notifications.notificationCentre', params, c => c.notifications.notificationCentre(params)), ['notifications']));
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

  const markRead = async (ids: number[]) => {
    const params = {ids, all: ids.length ? 0 : 1};
    try {
      await run('notifications.markNotificationsRead', params, c => c.notifications.markNotificationsRead(params));
      setInfo('Marked as read.');
      await load();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const save = async () => {
    const params = {
      email_notification: settings.email_notification ? 1 : 0,
      push_notification: settings.push_notification ? 1 : 0,
      sms_notification: settings.sms_notification ? 1 : 0,
      participant_notify_email: settings.participant_notify_email ? 1 : 0,
    };
    setSaving(true);
    try {
      await run('notifications.saveNotificationSettings', params, c => c.notifications.saveNotificationSettings(params));
      setInfo('Notification settings saved.');
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSaving(false);
    }
  };

  const unread = rows.filter(isUnread).length;

  return (
    <Page
      title="Notifications"
      subtitle="What Meet Hour has told you."
      sdkMethods={['notifications.notificationCentre', 'notifications.markNotificationsRead', 'notifications.saveNotificationSettings']}
      onRefresh={connected ? load : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          {error ? <Notice message={error} /> : null}
          {info ? <Notice kind="success" message={info} /> : null}
          <Card flush>
            <View style={[layout.row, layout.cardHead]}>
              <View style={[layout.flex, layout.row]}>
                <CardTitle>Inbox </CardTitle>
                {unread ? <Badge label={`${unread} unread`} kind="warning" /> : null}
              </View>
              {unread ? <LinkButton title="Mark all read" onPress={() => markRead([])} /> : null}
            </View>
            {loading && rows.length === 0 ? <Loading /> : null}
            {!loading && rows.length === 0 ? (
              <Empty message="Nothing new. Meet Hour tells you here about meetings, recordings and billing." />
            ) : null}
            {rows.map((n, i) => {
              const body = text(first(n, ['message', 'body', 'description']), '');
              return (
                <View key={String(n.id ?? i)} style={layout.item}>
                  <View style={layout.row}>
                    <Text style={layout.itemTitle}>
                      {text(first(n, ['title', 'subject', 'type']))}
                    </Text>
                    {isUnread(n) ? <Badge label="Unread" kind="warning" /> : null}
                  </View>
                  {body ? <Text style={styles.cardSubtitle}>{body}</Text> : null}
                  <View style={layout.row}>
                    <Text style={[styles.cardSubtitle, layout.flex]}>{text(first(n, ['created_at', 'date']))}</Text>
                    {isUnread(n) ? <LinkButton title="Mark read" onPress={() => markRead([Number(n.id)])} /> : null}
                  </View>
                </View>
              );
            })}
          </Card>
          <Card>
            <CardTitle>Settings</CardTitle>
            {SETTINGS.map(([key, label]) => (
              <SwitchRow
                key={key}
                label={label}
                value={settings[key]}
                onValueChange={v => setSettings(previous => ({...previous, [key]: v}))}
              />
            ))}
            <ButtonComponent title="Save settings" isLoading={saving} onPress={save} />
          </Card>
        </>
      )}
    </Page>
  );
}
