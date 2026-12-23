import React, {useCallback, useEffect, useState} from 'react';
import {Text} from 'react-native';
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
  Tabs,
  text,
} from '../components/ui';
import {describeError, isPlanError, listFrom, run, useSession} from '../services/session';
import styles from '../styles/styles';
import {apiDate, roomOf, webinarWhen} from './webinar/common';
import OverviewTab from './webinar/OverviewTab';
import RegistrationTab, {REGISTRATION_MODES} from './webinar/RegistrationTab';
import RegistrantsTab from './webinar/RegistrantsTab';
import PaymentsTab from './webinar/PaymentsTab';
import PeopleTab from './webinar/PeopleTab';

export {WEBINAR_ROLES, roomOf} from './webinar/common';

const DURATIONS = [
  {value: 30, label: '30 min'},
  {value: 60, label: '1 h'},
  {value: 90, label: '1 h 30'},
  {value: 120, label: '2 h'},
  {value: 180, label: '3 h'},
];

/** Schedule form: title, start, duration, time zone, audience mode, registration mode with capacity, notify. */
function ScheduleWebinarCard({onCreated}: {onCreated: () => void}) {
  const [topic, setTopic] = useState('');
  const [start, setStart] = useState(apiDate(new Date(Date.now() + 60 * 60 * 1000)));
  const [minutes, setMinutes] = useState(60);
  const [timezone, setTimezone] = useState('UTC');
  const [visitors, setVisitors] = useState(true);
  const [registration, setRegistration] = useState('none');
  const [externalUrl, setExternalUrl] = useState('');
  const [capacity, setCapacity] = useState('');
  const [notify, setNotify] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const schedule = async () => {
    const startAt = new Date(start.trim().replace(' ', 'T'));
    if (isNaN(startAt.getTime())) {
      setError('Enter the start as YYYY-MM-DD HH:mm.');
      return;
    }
    const params = {
      topic: topic.trim(),
      startAt: apiDate(startAt),
      endAt: apiDate(new Date(startAt.getTime() + minutes * 60 * 1000)),
      timezone: timezone.trim() || 'UTC',
      setup: {visitors},
      people: [{name: 'Audience link', role: 'visitor'}],
      registration: {
        mode: registration,
        ...(registration === 'external' ? {external_url: externalUrl.trim()} : {}),
        ...(registration !== 'none' && Number(capacity) ? {capacity: Number(capacity)} : {}),
      },
      // E-mail the people above their role links.
      notify,
    };
    setSaving(true);
    setError(undefined);
    try {
      await run('webinars.scheduleWebinar', params, c => c.webinars.scheduleWebinar(params as any));
      setTopic('');
      onCreated();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardTitle>Schedule a webinar</CardTitle>
      {error ? <Notice message={error} /> : null}
      <Field label="Webinar title" value={topic} onChangeText={setTopic} />
      <Field label="Starts (YYYY-MM-DD HH:mm)" value={start} onChangeText={setStart} />
      <Choice label="Duration" options={DURATIONS} value={minutes} onChange={setMinutes} />
      <Field label="Time zone" placeholder="Europe/Berlin" value={timezone} onChangeText={setTimezone} />
      <SwitchRow label="Audience (visitors) mode" value={visitors} onValueChange={setVisitors} />
      <Choice label="Registration" options={REGISTRATION_MODES} value={registration} onChange={setRegistration} />
      {registration === 'external' ? (
        <Field label="External registration URL" value={externalUrl} onChangeText={setExternalUrl} keyboardType="url" />
      ) : null}
      {registration !== 'none' ? (
        <Field label="Capacity (seats)" placeholder="Empty for no limit" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
      ) : null}
      <SwitchRow label="Notify people" value={notify} onValueChange={setNotify} />
      <Text style={styles.cardSubtitle}>Notify e-mails the people on the webinar their role links.</Text>
      <ButtonComponent title="Schedule" isLoading={saving} disabled={!topic.trim()} onPress={schedule} />
    </Card>
  );
}

/** Webinars: list and schedule. Needs the Webinar plan. */
export default function WebinarsScreen({onOpen}: {onOpen: (room: string, title?: string) => void}) {
  const {connected} = useSession();
  const [webinars, setWebinars] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [planMissing, setPlanMissing] = useState(false);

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
          <Card flush>
            {loading && webinars.length === 0 ? <Loading /> : null}
            {!loading && webinars.length === 0 ? <Empty message="No webinars yet." /> : null}
            {webinars.map(w => (
              <Row
                key={roomOf(w)}
                title={text(w.topic ?? w.title, roomOf(w))}
                subtitle={`${roomOf(w)} · ${webinarWhen(w.startAt ?? w.start_time)}`}
                onPress={() => onOpen(roomOf(w), text(w.topic ?? w.title, ''))}
              />
            ))}
          </Card>
          <ScheduleWebinarCard onCreated={load} />
        </>
      )}
    </Page>
  );
}

const TABS = ['Overview', 'Registration', 'Registrants', 'Payments', 'People'];

/** One webinar, in tabs as in Web/_shared/PAGES.md: Overview, Registration, Registrants, Payments and People. */
export function WebinarDetailsScreen({room, title, onBack}: {room: string; title?: string; onBack: () => void}) {
  const [tab, setTab] = useState(0);
  // Each tab loads its own data when it is opened.
  const body = [
    <OverviewTab key="o" room={room} onClose={onBack} />,
    <RegistrationTab key="r" room={room} />,
    <RegistrantsTab key="g" room={room} />,
    <PaymentsTab key="p" room={room} />,
    <PeopleTab key="e" room={room} />,
  ][tab];
  return (
    <Page
      title={title || 'Webinar'}
      subtitle="Role links, registration, registrants, payments and people."
      icon="W"
      sdkMethods={[
        'webinars.viewWebinar',
        'webinars.webinarToken',
        'webinars.deleteWebinar',
        'webinars.viewRegistration',
        'webinars.updateRegistration',
        'webinars.uploadRegistrationMedia',
        'webinars.listRegistrants',
        'webinars.createRegistrant',
        'webinars.viewRegistrant',
        'webinars.resendRegistrantEmail',
        'webinars.deleteRegistrants',
        'webinars.importRegistrants',
        'webinars.exportRegistrants',
        'webinars.listWebinarPayments',
        'webinars.listParticipants',
        'webinars.addParticipant',
        'webinars.updateParticipant',
        'webinars.removeParticipant',
      ]}
      right={<LinkButton title="Back" onPress={onBack} />}>
      <Tabs labels={TABS} selected={tab} onChange={setTab} />
      {body}
    </Page>
  );
}
