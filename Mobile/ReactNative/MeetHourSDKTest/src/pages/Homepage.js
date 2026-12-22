import React, {useCallback, useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Description from '../components/Description';
import ButtonComponent from '../components/ButtonComponent';
import {Notice, Page} from '../components/ui';
import {connect, describeError, run, useSession} from '../services/session';
import styles, {colors} from '../styles/styles';

const STEPS = [
  'Sign up at meethour.io for the Developer plan or higher. There is a 28-day free trial.',
  'In the Meet Hour dashboard, open the Developers menu and copy your Client ID, Client Secret and API Key.',
  "Put them, with your email and password, in your token backend (for example the Node.js example's .env). They never go into this app.",
  'Enter the backend URL on the Settings screen (or in src/config.ts) and tap "Connect".',
];

const HomePage = ({setSelectedScreen}) => {
  const session = useSession();
  const hasToken = session.connected;
  const [dashboard, setDashboard] = useState(null);
  const [dashboardError, setDashboardError] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      const response = await run('account.getDashboard', {}, c =>
        c.account.getDashboard({}),
      );
      setDashboard(response?.data ?? null);
    } catch (error) {
      setDashboardError(describeError(error));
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
      sdkMethods={['account.getUserDetails', 'account.getDashboard']}
      onRefresh={hasToken ? loadDashboard : undefined}>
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

function Stat({label, value}) {
  return (
    <View style={local.stat}>
      <Text style={local.statLabel}>{label}</Text>
      <Text style={local.statValue}>{value ?? 0}</Text>
    </View>
  );
}

const local = StyleSheet.create({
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
