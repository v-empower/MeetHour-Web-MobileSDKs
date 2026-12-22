import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {Badge, Card, CardTitle, KeyValue, LinkButton, Loading, Notice, Page, Row, confirm, text, layout} from '../components/ui';
import {describeError, listFrom, requestJoin, run} from '../services/session';
import styles from '../styles/styles';

const TOOL_SETTINGS: [string, string][] = [
  ['Whiteboard', 'WHITE_BOARD'],
  ['LivePad', 'LIVEPAD'],
  ['Presentation mode', 'PRESENTATION_MODE'],
  ['Share audio', 'SHARE_AUDIO'],
  ['Share video', 'SHARE_VIDEO'],
];

/** A meeting setting (1/0) from meeting.settings; a missing key means on, as in the meeting JWT. */
function onOff(settings: unknown, key: string): string {
  let map: any = settings;
  if (typeof map === 'string') {
    try {
      map = JSON.parse(map);
    } catch {
      map = {};
    }
  }
  const value = map?.[key];
  return value === undefined || value === null || String(value) === '1' || value === true ? 'On' : 'Off';
}

/** Meeting details: invitees, occurrences, cancel and delete. */
export default function MeetingDetailsScreen({meetingId, onBack}: {meetingId: string; onBack: () => void}) {
  const [response, setResponse] = useState<any>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    const params = {meeting_id: meetingId};
    try {
      setResponse(await run('meetings.viewMeeting', params, c => c.meetings.viewMeeting(params)));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, [meetingId]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (method: string, params: Record<string, unknown>, call: () => Promise<unknown>) => {
    try {
      await call();
      await load();
    } catch (e) {
      setError(describeError(e));
    }
    return method;
  };

  const cancel = async (occurrenceId?: number) => {
    const ok = await confirm(
      occurrenceId ? 'Cancel this occurrence?' : 'Cancel meeting?',
      occurrenceId
        ? `Cancels only this occurrence of ${meetingId}.`
        : `Cancels ${meetingId}. Invitees get a cancellation e-mail.`,
      'Cancel meeting',
    );
    if (!ok) {
      return;
    }
    const params = {meeting_id: meetingId, ...(occurrenceId ? {occurrence_id: occurrenceId} : {})};
    await act('meetings.cancelMeeting', params, () =>
      run('meetings.cancelMeeting', params, c => c.meetings.cancelMeeting(params)),
    );
  };

  const deleteOccurrence = async (occurrenceId: number) => {
    const ok = await confirm('Delete this occurrence?', 'Removes it from the series. The other occurrences stay.', 'Delete');
    if (!ok) {
      return;
    }
    const params = {meeting_id: meetingId, occurrence_id: occurrenceId};
    await act('meetings.deleteOccurrence', params, () =>
      run('meetings.deleteOccurrence', params, c => c.meetings.deleteOccurrence(params)),
    );
  };

  const remove = async () => {
    const ok = await confirm('Delete meeting?', `Deletes ${meetingId} and all its occurrences. This cannot be undone.`, 'Delete');
    if (!ok) {
      return;
    }
    const params = {meeting_id: meetingId};
    try {
      await run('meetings.deleteMeeting', params, c => c.meetings.deleteMeeting(params));
      onBack();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const meeting = response?.meeting ?? {};
  const occurrences = listFrom(response, ['occurrences']);
  const attendees = listFrom(response, ['meeting_attendees']);
  const recurring = Number(meeting.is_recurring) === 1;

  return (
    <Page
      title={text(meeting.topic, 'Meeting details')}
      subtitle="Meeting details, invitees and occurrences."
      sdkMethods={[
        'meetings.viewMeeting',
        'meetings.cancelMeeting',
        'meetings.deleteMeeting',
        'meetings.deleteOccurrence',
      ]}
      onRefresh={load}
      right={<LinkButton title="Back" onPress={onBack} />}>
      {loading && !response ? <Loading /> : null}
      {error ? <Notice message={error} /> : null}
      {response ? (
        <>
          <Card>
            <View style={layout.row}>
              <View style={layout.flex}>
                <CardTitle>Details</CardTitle>
              </View>
              {recurring ? <Badge label={`Recurring · ${text(meeting.recurrence_type, '')}`} /> : null}
            </View>
            <KeyValue
              rows={[
                ['Meeting ID', meeting.meeting_id],
                ['Passcode', meeting.passcode],
                ['Starts', meeting.start_time],
                ['Time zone', meeting.timezone],
                ['Duration', `${text(meeting.duration)} h`],
                ['Agenda', meeting.agenda],
                ['Organizer', response.organizer?.email],
                ...TOOL_SETTINGS.map(([label, key]): [string, unknown] => [label, onOff(meeting.settings, key)]),
              ]}
            />
            <ButtonComponent
              title="Join"
              onPress={() => {
                onBack();
                requestJoin({meetingId, pcode: meeting.pcode});
              }}
            />
            <ButtonComponent title="Cancel meeting" variant="secondary" onPress={() => cancel()} />
            <LinkButton title="Delete meeting" danger onPress={remove} />
          </Card>
          <Card>
            <CardTitle>Invitees</CardTitle>
            {attendees.length === 0 ? <Text style={styles.cardSubtitle}>No invitees.</Text> : null}
            {attendees.map(a => (
              <KeyValue key={a.email} rows={[[`${text(a.first_name, '')} ${text(a.last_name, '')}`.trim(), a.email]]} />
            ))}
          </Card>
          {recurring || occurrences.length > 1 ? (
            <Card flush>
              <View style={layout.cardHead}>
                <CardTitle>Occurrences</CardTitle>
              </View>
              {occurrences.map(o => (
                <View key={String(o.occurrence_id)}>
                  <Row title={text(o.meeting_at)} subtitle={`Occurrence ${text(o.occurrence)}`} />
                  <View style={layout.actions}>
                    <LinkButton title="Cancel this occurrence" onPress={() => cancel(Number(o.occurrence_id))} />
                    <LinkButton title="Delete this occurrence" danger onPress={() => deleteOccurrence(Number(o.occurrence_id))} />
                  </View>
                </View>
              ))}
            </Card>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
