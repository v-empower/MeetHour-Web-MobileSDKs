import React, {useCallback, useEffect, useState} from 'react';
import {Text, TextInput, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {Badge, Card, CardTitle, ConnectFirst, Empty, KeyValue, LinkButton, Loading, Notice, Page, Row, confirm, text, layout} from '../components/ui';
import {describeError, isPlanError, listFrom, requestJoin, run, useSession} from '../services/session';
import styles from '../styles/styles';

export const WEBINAR_ROLES = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'] as const;

export const roomOf = (w: any): string => text(w?.room ?? w?.meeting_id ?? w?.schedule?.room, '');

function when(value: unknown) {
  const ms = Number(value);
  return ms > 100000000000 ? new Date(ms).toLocaleString() : text(value);
}

const pad = (n: number) => String(n).padStart(2, '0');
const apiDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Webinars: list and schedule. Needs the Webinar plan. */
export default function WebinarsScreen({onOpen}: {onOpen: (room: string) => void}) {
  const {connected} = useSession();
  const [webinars, setWebinars] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [planMissing, setPlanMissing] = useState(false);
  const [topic, setTopic] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [scheduling, setScheduling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    setPlanMissing(false);
    try {
      const response = await run('webinars.listWebinars', {}, c => c.webinars.listWebinars({}));
      setWebinars(listFrom(response, ['schedules', 'webinars', 'meetings', 'items']));
    } catch (e) {
      setPlanMissing(isPlanError(e));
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

  const schedule = async () => {
    // Starts in one hour, for one hour, in the given time zone.
    const start = new Date(Date.now() + 60 * 60 * 1000);
    const params = {
      topic: topic.trim(),
      startAt: apiDate(start),
      endAt: apiDate(new Date(start.getTime() + 60 * 60 * 1000)),
      timezone: timezone.trim() || 'UTC',
      setup: {visitors: true},
      people: [{name: 'Audience link', role: 'visitor'}],
    };
    setScheduling(true);
    try {
      await run('webinars.scheduleWebinar', params, c => c.webinars.scheduleWebinar(params));
      setTopic('');
      await load();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setScheduling(false);
    }
  };

  return (
    <Page
      title="Webinars"
      subtitle="Webinars with registration, panelists and an audience."
      sdkMethods={['webinars.listWebinars', 'webinars.scheduleWebinar']}
      onRefresh={connected ? load : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : planMissing ? (
        <Notice
          kind="warning"
          message={`${error ?? 'Webinars need the Webinar plan.'} Upgrade to the Webinar plan in the Meet Hour dashboard (Subscription) to use webinars.`}
        />
      ) : (
        <>
          {error ? <Notice message={error} /> : null}
          <Card>
            <CardTitle>Schedule a webinar</CardTitle>
            <Text style={styles.cardSubtitle}>Starts in one hour and lasts one hour, with audience (visitors) mode on.</Text>
            <Text style={styles.label}>Title</Text>
            <TextInput accessibilityLabel="Webinar title" style={styles.input} value={topic} onChangeText={setTopic} />
            <Text style={styles.label}>Time zone</Text>
            <TextInput accessibilityLabel="Time zone" style={styles.input} autoCapitalize="none" value={timezone} onChangeText={setTimezone} />
            <ButtonComponent title="Schedule" isLoading={scheduling} disabled={!topic.trim()} onPress={schedule} />
          </Card>
          <Card flush>
            {loading && webinars.length === 0 ? <Loading /> : null}
            {!loading && webinars.length === 0 ? <Empty message="No webinars yet." /> : null}
            {webinars.map(w => (
              <Row
                key={roomOf(w)}
                title={text(w.topic ?? w.title, roomOf(w))}
                subtitle={`${roomOf(w)} · ${when(w.startAt ?? w.start_time)}`}
                onPress={() => onOpen(roomOf(w))}
              />
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}

/** One webinar: role links, join with a role token, registrants. */
export function WebinarDetailsScreen({room, onBack}: {room: string; onBack: () => void}) {
  const [webinar, setWebinar] = useState<any>();
  const [registrants, setRegistrants] = useState<any[]>([]);
  const [tokens, setTokens] = useState<Record<string, any>>({});
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [registrant, setRegistrant] = useState({first_name: '', last_name: '', email: ''});

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    const params = {room};
    try {
      setWebinar(await run('webinars.viewWebinar', params, c => c.webinars.viewWebinar(params)));
      setRegistrants(listFrom(await run('webinars.listRegistrants', params, c => c.webinars.listRegistrants(params)), ['registrants']));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, [room]);

  useEffect(() => {
    load();
  }, [load]);

  const getToken = async (role: string) => {
    const params = {room, role, name: role === 'visitor' ? 'Audience' : `Example ${role}`};
    try {
      const response = await run('webinars.webinarToken', params, c => c.webinars.webinarToken(params));
      setTokens(previous => ({...previous, [role]: response}));
    } catch (e) {
      setError(describeError(e));
    }
  };

  const joinAs = (role: string) => {
    const token = tokens[role];
    const link = text(token?.joinURL ?? token?.joinUrl, '');
    const pcode = /[?&]pcode=([^&]+)/.exec(link)?.[1];
    onBack();
    requestJoin({meetingId: room, token: token?.jwt, pcode, label: `Webinar · ${role}`});
  };

  const addRegistrant = async () => {
    const params = {room, ...registrant};
    try {
      await run('webinars.createRegistrant', params, c => c.webinars.createRegistrant(params));
      setRegistrant({first_name: '', last_name: '', email: ''});
      await load();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const remove = async () => {
    if (!(await confirm('Remove webinar?', `Turns ${room} back into a normal meeting. The meeting itself stays.`, 'Remove'))) {
      return;
    }
    const params = {room};
    try {
      await run('webinars.deleteWebinar', params, c => c.webinars.deleteWebinar(params));
      onBack();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const schedule = webinar?.schedule ?? webinar ?? {};
  return (
    <Page
      title={text(webinar?.meeting?.topic ?? schedule.topic, 'Webinar')}
      subtitle="Role links, registrants and joining with a role token."
      sdkMethods={['webinars.viewWebinar', 'webinars.webinarToken', 'webinars.listRegistrants', 'webinars.createRegistrant', 'webinars.deleteWebinar']}
      onRefresh={load}
      right={<LinkButton title="Back" onPress={onBack} />}>
      {loading && !webinar ? <Loading /> : null}
      {error ? <Notice message={error} /> : null}
      <Card>
        <CardTitle>Details</CardTitle>
        <KeyValue
          rows={[
            ['Room', room],
            ['Starts', when(schedule.startAt)],
            ['Ends', when(schedule.endAt)],
          ]}
        />
        <LinkButton title="Remove webinar" danger onPress={remove} />
      </Card>
      <Card>
        <CardTitle>Role links</CardTitle>
        <Text style={styles.cardSubtitle}>Each link carries a join token for one role. Treat it like a password.</Text>
        {WEBINAR_ROLES.map(role => (
          <View key={role} style={layout.rowPadded}>
            <Text style={layout.roleLabel}>{role}</Text>
            {tokens[role] ? (
              <LinkButton title={`Join as ${role}`} onPress={() => joinAs(role)} />
            ) : (
              <LinkButton title="Get link" onPress={() => getToken(role)} />
            )}
          </View>
        ))}
      </Card>
      <Card>
        <CardTitle>Registrants</CardTitle>
        {registrants.length === 0 ? <Text style={styles.cardSubtitle}>No registrants yet.</Text> : null}
        {registrants.map(r => (
          <View key={String(r.id ?? r.email)} style={layout.rowPadded}>
            <Text style={layout.flex}>
              {text(r.name, `${text(r.first_name, '')} ${text(r.last_name, '')}`)} · {text(r.email)}
            </Text>
            <Badge label={text(r.source, 'api')} />
          </View>
        ))}
        <Text style={styles.label}>Add registrant</Text>
        <TextInput accessibilityLabel="First name" placeholder="First name" style={styles.input} value={registrant.first_name} onChangeText={v => setRegistrant({...registrant, first_name: v})} />
        <TextInput accessibilityLabel="Last name" placeholder="Last name" style={[styles.input, layout.mt8]} value={registrant.last_name} onChangeText={v => setRegistrant({...registrant, last_name: v})} />
        <TextInput
          accessibilityLabel="Registrant email"
          placeholder="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          style={[styles.input, layout.mt8]}
          value={registrant.email}
          onChangeText={v => setRegistrant({...registrant, email: v})}
        />
        <ButtonComponent
          title="Add registrant"
          variant="secondary"
          disabled={!registrant.first_name || !registrant.email.includes('@')}
          onPress={addRegistrant}
        />
      </Card>
    </Page>
  );
}
