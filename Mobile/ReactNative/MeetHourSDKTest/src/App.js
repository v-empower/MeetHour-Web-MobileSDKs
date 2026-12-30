import React, {useEffect, useState} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {MeetHourView} from 'react-native-meet-hour-sdk';
import Header from './components/Header';
import TabBar, {MORE_SECTIONS} from './components/TabBar';
import {Card, Page, Row} from './components/ui';
import HomePage from './pages/Homepage';
import ScheduleMeetingPage from './pages/ScheduleMeetingPage';
import JoinMeeting from './pages/JoinMeeting';
import MeetingsScreen from './screens/MeetingsScreen';
import MeetingDetailsScreen from './screens/MeetingDetailsScreen';
import ContactsScreen from './screens/ContactsScreen';
import RecordingsScreen from './screens/RecordingsScreen';
import WebinarsScreen, {WebinarDetailsScreen} from './screens/WebinarsScreen';
import SettingsScreen from './screens/SettingsScreen';
import HostsScreen from './screens/HostsScreen';
import TranscriptionsScreen from './screens/TranscriptionsScreen';
import AnalyticsScreen from './screens/AnalyticsScreen';
import SubscriptionScreen from './screens/SubscriptionScreen';
import NotificationsScreen from './screens/NotificationsScreen';
import WebhooksScreen from './screens/WebhooksScreen';
import ApiExplorerScreen from './screens/ApiExplorerScreen';
import {restore, useSession} from './services/session';
import styles, {colors} from './styles/styles';

/** More: the other screens as a grouped list, in the web sidebar's sections. */
function MoreScreen({onSelect}) {
  return (
    <Page title="More" subtitle="Everything else in the example, grouped as on the web." icon="⋯">
      {MORE_SECTIONS.map(section => (
        <View key={section.title}>
          <Text accessibilityRole="header" style={local.section}>
            {section.title.toUpperCase()}
          </Text>
          <Card flush>
            {section.screens.map(screen => (
              <Row
                key={screen.key}
                title={screen.title}
                subtitle={screen.subtitle}
                onPress={() => onSelect(screen.key)}
                right={<Text style={local.chevron}>›</Text>}
              />
            ))}
          </Card>
        </View>
      ))}
    </Page>
  );
}

/** Screens under More, by key. */
const MORE_PAGES = {
  Contacts: ContactsScreen,
  Recordings: RecordingsScreen,
  Settings: SettingsScreen,
  Hosts: HostsScreen,
  Transcriptions: TranscriptionsScreen,
  Analytics: AnalyticsScreen,
  Subscription: SubscriptionScreen,
  Notifications: NotificationsScreen,
  Webhooks: WebhooksScreen,
  ApiExplorer: ApiExplorerScreen,
};

function App() {
  const session = useSession();
  const [selectedScreen, setSelectedScreen] = useState('HomePage');
  const [recentMeetingId, setRecentMeetingId] = useState(null);
  // A details screen on top of the current tab: {type: 'meeting', id} or {type: 'webinar', room}.
  const [detail, setDetail] = useState(null);

  // iOS: the meeting is shown in a MeetHourView inside this app. (On Android
  // it opens in its own screen, see JoinMeeting.)
  const [meetingOptions, setMeetingOptions] = useState(null);

  useEffect(() => {
    restore();
  }, []);

  // A join asked for on another screen opens the Join tab, which handles it.
  useEffect(() => {
    if (session.pendingJoin) {
      setDetail(null);
      setSelectedScreen('JoinMeeting');
    }
  }, [session.pendingJoin]);

  const select = key => {
    setDetail(null);
    setSelectedScreen(key);
  };

  if (meetingOptions) {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <View style={local.meeting}>
          <MeetHourView
            style={styles.meetHourViewContainer}
            options={meetingOptions}
            onConferenceTerminated={() => setMeetingOptions(null)}
            onConferenceJoined={event =>
              console.log('onConferenceJoined', event.nativeEvent)
            }
            onConferenceWillJoin={event =>
              console.log('onConferenceWillJoin', event.nativeEvent)
            }
          />
        </View>
      </SafeAreaProvider>
    );
  }

  let page;
  if (detail?.type === 'meeting') {
    page = (
      <MeetingDetailsScreen
        meetingId={detail.id}
        onBack={() => setDetail(null)}
      />
    );
  } else if (detail?.type === 'webinar') {
    page = (
      <WebinarDetailsScreen
        room={detail.room}
        title={detail.title}
        onBack={() => setDetail(null)}
      />
    );
  } else if (selectedScreen === 'Meetings') {
    page = <MeetingsScreen onOpen={id => setDetail({type: 'meeting', id})} />;
  } else if (selectedScreen === 'ScheduleMeeting') {
    page = (
      <ScheduleMeetingPage
        setSelectedScreen={select}
        onMeetingCreated={setRecentMeetingId}
      />
    );
  } else if (selectedScreen === 'JoinMeeting') {
    page = (
      <JoinMeeting
        setSelectedScreen={select}
        onShowMeeting={setMeetingOptions}
        initialMeetingId={recentMeetingId}
      />
    );
  } else if (MORE_PAGES[selectedScreen]) {
    const Screen = MORE_PAGES[selectedScreen];
    page = <Screen />;
  } else if (selectedScreen === 'Webinars') {
    page = (
      <WebinarsScreen
        onOpen={(room, title) => setDetail({type: 'webinar', room, title})}
      />
    );
  } else if (selectedScreen === 'More') {
    page = <MoreScreen onSelect={select} />;
  } else {
    page = <HomePage setSelectedScreen={select} />;
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />
      <View style={local.root}>
        <Header />
        <KeyboardAvoidingView
          style={local.content}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {page}
        </KeyboardAvoidingView>
        <TabBar selected={selectedScreen} onSelect={select} />
      </View>
    </SafeAreaProvider>
  );
}

const local = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
  meeting: {
    flex: 1,
    backgroundColor: '#000000',
  },
  section: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.muted,
    marginLeft: 4,
    marginBottom: 6,
  },
  chevron: {
    fontSize: 22,
    color: colors.placeholder,
  },
});

export default App;
