import React, {useCallback, useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {Badge, Card, ConnectFirst, Empty, LinkButton, Loading, Notice, Page, Tabs, confirm, formatDay, formatDuration, formatTime, parseApiDate, text, layout} from '../components/ui';
import {colors} from '../styles/styles';
import {describeError, isOrganizer, listFrom, requestJoin, run, useSession} from '../services/session';

const LISTS = [
  {label: 'Upcoming', method: 'meetings.upcomingMeetings', call: 'upcomingMeetings'},
  {label: 'Past', method: 'meetings.completedMeetings', call: 'completedMeetings'},
  {label: 'Missed', method: 'meetings.missedMeetings', call: 'missedMeetings'},
  {label: 'Archived', method: 'meetings.archivedMeetings', call: 'archivedMeetings'},
] as const;

const PAGE_SIZE = 10;

/** Meetings: upcoming, past, missed and archived lists with paging. */
export default function MeetingsScreen({onOpen}: {onOpen: (meetingId: string) => void}) {
  const {connected} = useSession();
  const [tab, setTab] = useState(0);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(
    async (list: number, pageNo: number) => {
      const def = LISTS[list];
      const params = {limit: PAGE_SIZE, page: pageNo};
      setLoading(true);
      setError(undefined);
      try {
        const response: any = await run(def.method, params, c => c.meetings[def.call](params));
        const items = listFrom(response, ['meetings', 'archived_meetings']);
        setMeetings(previous => (pageNo === 1 ? items : [...previous, ...items]));
        setTotalPages(Number(response?.total_pages) || 1);
        setPage(pageNo);
      } catch (e) {
        setError(describeError(e));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (connected) {
      load(tab, 1);
    }
  }, [connected, tab, load]);

  const remove = async (meeting: any) => {
    const ok = await confirm(
      'Delete meeting?',
      `Deletes "${text(meeting.topic)}" (${meeting.meeting_id}) and its occurrences. This cannot be undone.`,
      'Delete',
    );
    if (!ok) {
      return;
    }
    const params = {meeting_id: meeting.meeting_id};
    try {
      await run('meetings.deleteMeeting', params, c => c.meetings.deleteMeeting(params));
      load(tab, 1);
    } catch (e) {
      setError(describeError(e));
    }
  };

  /** Invitees decline (meetings.cancelMeeting); organizers can't, they archive or delete. */
  const decline = async (meeting: any) => {
    const ok = await confirm('Decline this meeting?', `Tells the organizer you won't attend "${text(meeting.topic)}".`, 'Decline');
    if (!ok) {
      return;
    }
    const params = {meeting_id: meeting.meeting_id};
    try {
      await run('meetings.cancelMeeting', params, c => c.meetings.cancelMeeting(params));
      load(tab, 1);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const archive = async (meeting: any) => {
    if (!(await confirm('Archive this meeting?', 'It moves to the Archived tab.', 'Archive'))) {
      return;
    }
    const params = {id: meeting.id, meeting_id: meeting.meeting_id};
    try {
      await run('meetings.archiveMeeting', params, c => c.meetings.archiveMeeting(params));
      load(tab, 1);
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <Page
      title="Meetings"
      subtitle="Upcoming, past, missed and archived meetings."
      sdkMethods={[...LISTS.map(l => l.method), 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting']}
      onRefresh={connected ? () => load(tab, 1) : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          <Tabs labels={LISTS.map(l => l.label)} selected={tab} onChange={setTab} />
          {error ? <Notice message={error} /> : null}
          <Card flush>
            {loading && meetings.length === 0 ? <Loading /> : null}
            {!loading && meetings.length === 0 && !error ? (
              <Empty message={`No ${LISTS[tab].label.toLowerCase()} meetings.`} />
            ) : null}
            {meetings.map(m => (
              <View key={`${m.meeting_id}-${m.occurrence_id ?? ''}`}>
                <MeetingRow meeting={m} onOpen={() => onOpen(String(m.meeting_id))} />
                <View style={[layout.actions, row.actions]}>
                  {/* Organizers archive or delete; invitees decline. */}
                  {isOrganizer(m) && tab !== 3 ? <LinkButton title="Archive" onPress={() => archive(m)} /> : null}
                  {isOrganizer(m) ? <LinkButton title="Delete" danger onPress={() => remove(m)} /> : null}
                  {!isOrganizer(m) ? <LinkButton title="Decline" onPress={() => decline(m)} /> : null}
                </View>
              </View>
            ))}
          </Card>
          {page < totalPages ? (
            <ButtonComponent
              title={`Load more (page ${page + 1} of ${totalPages})`}
              variant="secondary"
              isLoading={loading}
              onPress={() => load(tab, page + 1)}
            />
          ) : null}
        </>
      )}
    </Page>
  );
}

/** One meeting: day and time, title, length, role and recurrence badges, and a Join button. */
function MeetingRow({meeting: m, onOpen}: {meeting: any; onOpen: () => void}) {
  const at = parseApiDate(m.meeting_at ?? m.start_time);
  const length = formatDuration(m.duration);
  return (
    <View style={row.container}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={({pressed}) => [row.main, pressed && row.pressed]}>
        <View style={row.when}>
          <Text style={row.day}>{at ? formatDay(at) : '—'}</Text>
          <Text style={row.time}>{at ? formatTime(at) : ''}</Text>
        </View>
        <View style={row.body}>
          <Text style={row.title} numberOfLines={2}>
            {text(m.topic, 'Untitled meeting')}
          </Text>
          <Text style={row.meta}>{[length, text(m.timezone, '')].filter(Boolean).join(' · ')}</Text>
          <View style={row.badges}>
            {isOrganizer(m) ? <Badge label="Organizer" kind="success" /> : <Badge label="Invited" kind="violet" />}
            {Number(m.is_recurring) === 1 ? <Badge label="Recurring" /> : null}
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => requestJoin({meetingId: String(m.meeting_id)})}
        style={({pressed}) => [row.join, pressed && row.joinPressed]}>
        <Text style={row.joinText}>Join</Text>
      </Pressable>
    </View>
  );
}

const row = StyleSheet.create({
  container: {flexDirection: 'row', alignItems: 'center', paddingRight: 12, paddingTop: 12},
  main: {flex: 1, flexDirection: 'row', paddingHorizontal: 16},
  pressed: {opacity: 0.7},
  when: {width: 84, paddingTop: 2},
  day: {fontSize: 13, fontWeight: '700', color: colors.primary},
  time: {fontSize: 13, color: colors.muted, marginTop: 2},
  body: {flex: 1},
  title: {fontSize: 16, fontWeight: '600', color: colors.text},
  meta: {fontSize: 13, color: colors.muted, marginTop: 2},
  badges: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 6},
  join: {backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9},
  joinPressed: {backgroundColor: colors.primaryDark},
  joinText: {color: colors.white, fontWeight: '700', fontSize: 14},
  actions: {paddingLeft: 92, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider},
});
