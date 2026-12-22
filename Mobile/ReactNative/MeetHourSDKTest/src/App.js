import React, {useState} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {MeetHourView} from 'react-native-meet-hour-sdk';
import Header from './components/Header';
import TabBar from './components/TabBar';
import HomePage from './pages/Homepage';
import ScheduleMeetingPage from './pages/ScheduleMeetingPage';
import JoinMeeting from './pages/JoinMeeting';
import styles, {colors} from './styles/styles';

function App() {
  const [selectedScreen, setSelectedScreen] = useState('HomePage');
  const [recentMeetingId, setRecentMeetingId] = useState(null);

  // iOS: the meeting is shown in a MeetHourView inside this app. (On Android
  // it opens in its own screen, see JoinMeeting.)
  const [meetingOptions, setMeetingOptions] = useState(null);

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
  if (selectedScreen === 'ScheduleMeeting') {
    page = (
      <ScheduleMeetingPage
        setSelectedScreen={setSelectedScreen}
        onMeetingCreated={setRecentMeetingId}
      />
    );
  } else if (selectedScreen === 'JoinMeeting') {
    page = (
      <JoinMeeting
        setSelectedScreen={setSelectedScreen}
        onShowMeeting={setMeetingOptions}
        initialMeetingId={recentMeetingId}
      />
    );
  } else {
    page = <HomePage setSelectedScreen={setSelectedScreen} />;
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={colors.card} />
      <View style={local.root}>
        <Header />
        <KeyboardAvoidingView
          style={local.content}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {page}
        </KeyboardAvoidingView>
        <TabBar selected={selectedScreen} onSelect={setSelectedScreen} />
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
});

export default App;
