import React, {useCallback, useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Description from '../components/Description';
import ButtonComponent from '../components/ButtonComponent';
import {Notice, Page, formatDay, formatTime, parseApiDate, text} from '../components/ui';
import {connect, describeError, listFrom, requestJoin, run, useSession} from '../services/session';
import styles, {colors} from '../styles/styles';

const STEPS = [
  'Sign up at meethour.io for the Developer plan or higher. The free trial is 2 days without a card, or 5 days if you add a card.',
  'In the Meet Hour dashboard, open the Developers menu and copy your Client ID, Client Secret and API Key.',
  "Put them, with your email and password, in your token backend (for example the Node.js example's .env). They never go into this app.",
  'Enter the backend URL on the Settings screen (or in src/config.ts) and tap "Connect".',
];

const HomePage = ({setSelectedScreen}) => {
  const session = useSession();
  const hasToken = session.connected;
  const [dashboard, setDashboard] = useState(null);
  const [dashboardError, setDashboardError] = useState(null);
  const [next, setNext] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      const response = await run('account.getDashboard', {}, c =>
        c.account.getDashboard({}),
      );
      setDashboard(response?.data ?? null);
    } catch (error) {
      setDashboardError(describeError(error));
    }
    try {
      const upcoming = await run('meetings.upcomingMeetings', {limit: 1, page: 1}, c =>
        c.meetings.upcomingMeetings({limit: 1, page: 1}),
      );
      setNext(listFrom(upcoming, ['meetings'])[0] ?? null);
    } catch {
      // The Meetings screen shows the error; Home just leaves the card out.
    }
  }, []);

  useEffect(() => {
    if (hasToken) {
      loadDashboard();
    }
  }, [hasToken, loadDashboard]);

  const onConnect = () => {
    if (!session.backendUrl) {
      setSelectedScreen('Settings');
      return;
    }
    connect();
  };

  const summary = dashboard?.summary_report?.[0] ?? {};

  return (
    <Page
      title="Welcome"
      subtitle="Connect your Meet Hour developer account, then schedule your first meeting."
      sdkMethods={['account.getUserDetails', 'account.getDashboard', 'meetings.upcomingMeetings']}
      onRefresh={hasToken ? loadDashboard : undefined}>
      {hasToken && next ? <NextMeeting meeting={next} onAll={() => setSelectedScreen('Meetings')} /> : null}
      {hasToken ? (
        <View style={local.actions}>
          <QuickAction label="Schedule a meeting" hint="Now or later" onPress={() => setSelectedScreen('ScheduleMeeting')} />
          <QuickAction label="Join a meeting" hint="By ID or link" onPress={() => setSelectedScreen('JoinMeeting')} />
          <QuickAction label="Invite contacts" hint="People and groups" onPress={() => setSelectedScreen('Contacts')} />
          <QuickAction label="Host a webinar" hint="Webinar plan" onPress={() => setSelectedScreen('Webinars')} />
        </View>
      ) : null}
      {hasToken && dashboard ? (
        <View style={local.stats}>
          <Stat label="Upcoming meetings" value={summary.total_upcoming_meeting} />
          <Stat label="Contacts" value={dashboard?.total_user_contacts} />
          <Stat label="Recordings" value={dashboard?.total_user_recordings} />
        </View>
      ) : null}
      {session.userDetailsError ? (
        <Notice
          kind="warning"
          message={`Connected, but your account details could not be read: ${session.userDetailsError}`}
        />
      ) : null}
      {dashboardError ? (
        <Notice message={`The dashboard could not be loaded: ${dashboardError}`} />
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Connect your developer account</Text>
        <Description steps={STEPS} />

        {session.connectError ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{session.connectError}</Text>
          </View>
        ) : null}

        <View style={[local.status, hasToken && local.statusDone]}>
          <View style={[local.dot, hasToken && local.dotDone]} />
          <Text style={[local.statusText, hasToken && local.statusTextDone]}>
            {hasToken
              ? `Connected as ${session.userEmail || 'your account'}`
              : 'Not connected'}
          </Text>
        </View>

        <ButtonComponent
          title={hasToken ? 'Reconnect' : 'Connect'}
          isLoading={session.connecting}
          onPress={onConnect}
        />
        {hasToken ? (
          <ButtonComponent
            title="Next: schedule a meeting"
            variant="secondary"
            onPress={() => setSelectedScreen('ScheduleMeeting')}
          />
        ) : null}
      </View>
    </Page>
  );
};

function NextMeeting({meeting, onAll}) {
  const at = parseApiDate(meeting.meeting_at ?? meeting.start_time);
  return (
    <View style={local.next}>
      <Text style={local.nextLabel}>NEXT MEETING</Text>
      <Text style={local.nextTitle}>{text(meeting.topic, 'Untitled meeting')}</Text>
      <Text style={local.nextWhen}>{at ? `${formatDay(at)} · ${formatTime(at)}` : text(meeting.meeting_at)}</Text>
      <View style={local.nextButtons}>
        <Pressable
          accessibilityRole="button"
          onPress={() => requestJoin({meetingId: String(meeting.meeting_id)})}
          style={({pressed}) => [local.nextJoin, pressed && local.pressed]}>
          <Text style={local.nextJoinText}>Join now</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onAll} style={({pressed}) => [local.nextAll, pressed && local.pressed]}>
          <Text style={local.nextAllText}>All meetings</Text>
        </Pressable>
      </View>
    </View>
  );
}

function QuickAction({label, hint, onPress}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({pressed}) => [local.action, pressed && local.pressed]}>
      <Text style={local.actionLabel}>{label}</Text>
      <Text style={local.actionHint}>{hint}</Text>
    </Pressable>
  );
}

function Stat({label, value}) {
  return (
    <View style={local.stat}>
      <Text style={local.statLabel}>{label}</Text>
      <Text style={local.statValue}>{value ?? 0}</Text>
    </View>
  );
}

const local = StyleSheet.create({
  next: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
  },
  nextLabel: {color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '700', letterSpacing: 1},
  nextTitle: {color: colors.white, fontSize: 20, fontWeight: '700', marginTop: 6},
  nextWhen: {color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 4},
  nextButtons: {flexDirection: 'row', marginTop: 14},
  nextJoin: {backgroundColor: colors.white, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9, marginRight: 10},
  nextJoinText: {color: colors.primary, fontWeight: '700'},
  nextAll: {borderColor: 'rgba(255,255,255,0.6)', borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8},
  nextAllText: {color: colors.white, fontWeight: '600'},
  pressed: {opacity: 0.75},
  actions: {flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, marginBottom: 11},
  action: {
    flexBasis: '46%',
    flexGrow: 1,
    margin: 5,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 14,
  },
  actionLabel: {fontSize: 15, fontWeight: '700', color: colors.text},
  actionHint: {fontSize: 13, color: colors.muted, marginTop: 2},
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  stat: {
    flexGrow: 1,
    minWidth: 100,
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  statLabel: {
    fontSize: 13,
    color: colors.muted,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.background,
  },
  statusDone: {
    backgroundColor: colors.successSoft,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
    backgroundColor: colors.placeholder,
  },
  dotDone: {
    backgroundColor: colors.success,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.muted,
  },
  statusTextDone: {
    color: colors.success,
  },
});

export default HomePage;
