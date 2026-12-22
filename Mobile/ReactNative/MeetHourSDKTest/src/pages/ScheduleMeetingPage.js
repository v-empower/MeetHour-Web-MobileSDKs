import React, {useState} from 'react';
import {Alert, ScrollView, Text, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as RNLocalize from 'react-native-localize';
import {ApiCallsPanel} from '../components/ui';
import {describeError, run, useSession} from '../services/session';
import {DEFAULT_TOOLS, meetingToolParams} from '../components/MeetingTools';
import ScheduleMeetingForm from '../components/ScheduleMeetingForm';
import ModalView from '../components/ModalView';
import ButtonComponent from '../components/ButtonComponent';
import styles from '../styles/styles';
import {toMeetingDateTime} from '../utils/meeting';

const ScheduleMeetingPage = ({setSelectedScreen, onMeetingCreated}) => {
  const [open, setOpen] = useState(false);
  const [popupFields, setPopupFields] = useState({});
  const [isInstantLoading, setIsInstantLoading] = useState(false);
  const hasToken = useSession().connected;

  /** Remembers the new meeting for the Join page and shows its details. */
  const showCreatedMeeting = async data => {
    if (!data?.meeting_id) {
      throw new Error('The created meeting did not include a meeting ID.');
    }
    const meetingId = String(data.meeting_id);
    await AsyncStorage.setItem('meetingId', meetingId);
    onMeetingCreated(meetingId);
    setPopupFields({
      meeting_id: meetingId,
      passcode: data.passcode,
      joinURL: data.joinURL,
    });
    setOpen(true);
  };

  /** A meeting that starts now, with you (the account owner) as the moderator. */
  const instantMeeting = async () => {
    setIsInstantLoading(true);
    let response;
    try {
      const user = await run('account.getUserDetails', {}, c =>
        c.account.getUserDetails({}),
      );
      const [firstName, ...lastName] = (user?.data?.name || '').split(' ');

      const params = {
        meeting_name: 'Quick Meeting',
        agenda: '',
        passcode: '123456',
        ...toMeetingDateTime(new Date()),
        duration_hr: 1,
        duration_min: 0,
        timezone: RNLocalize.getTimeZone(),
        instructions: 'Team call, join as soon as possible',
        is_show_portal: 0,
        ...meetingToolParams(DEFAULT_TOOLS, ['ALLOW_GUEST', 'JOIN_ANYTIME']),
        hostusers: [
          {
            first_name: firstName,
            last_name: lastName.join(' '),
            email: user?.data?.email,
          },
        ],
      };
      response = await run('meetings.scheduleMeeting', params, c =>
        c.meetings.scheduleMeeting(params),
      );
      if (!response?.success) {
        throw new Error(
          response?.message || 'The meeting could not be created',
        );
      }
      await showCreatedMeeting(response.data);
    } catch (error) {
      Alert.alert('Could not create the meeting', describeError(error));
    } finally {
      setIsInstantLoading(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.pageTitle}>Schedule</Text>
      <Text style={styles.pageIntro}>
        Create a meeting now, or schedule one for later.
      </Text>

      {!hasToken ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Not connected</Text>
          <Text style={styles.cardSubtitle}>
            Connect on the Home screen first.
          </Text>
          <ButtonComponent
            title="Go to Home"
            onPress={() => setSelectedScreen('HomePage')}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Instant meeting</Text>
        <Text style={styles.cardSubtitle}>
          Starts right away, with you as the moderator.
        </Text>
        <ButtonComponent
          title="Start instant meeting"
          isLoading={isInstantLoading}
          onPress={instantMeeting}
        />
      </View>

      {hasToken ? <ScheduleMeetingForm onScheduled={showCreatedMeeting} /> : null}

      <ApiCallsPanel
        methods={[
          'utility.getTimezones',
          'contacts.listContacts',
          'account.getUserDetails',
          'meetings.scheduleMeeting',
        ]}
      />

      <ModalView
        open={open}
        setOpen={setOpen}
        popupFields={popupFields}
        setSelectedScreen={setSelectedScreen}
      />
    </ScrollView>
  );
};

export default ScheduleMeetingPage;
