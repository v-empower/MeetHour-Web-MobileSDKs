import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, Text, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as RNLocalize from 'react-native-localize';
import {ApiServices} from 'react-native-meet-hour-sdk';
import ScheduleMeetingForm from '../components/ScheduleMeetingForm';
import ModalView from '../components/ModalView';
import ButtonComponent from '../components/ButtonComponent';
import styles from '../styles/styles';
import {toMeetingDateTime} from '../utils/meeting';

const ScheduleMeetingPage = ({setSelectedScreen, onMeetingCreated}) => {
  const [open, setOpen] = useState(false);
  const [popupFields, setPopupFields] = useState({});
  const [isInstantLoading, setIsInstantLoading] = useState(false);
  const [hasToken, setHasToken] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem('accessToken')
      .then(token => setHasToken(Boolean(token)))
      .catch(() => setHasToken(false));
  }, []);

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
      const accessToken = await AsyncStorage.getItem('accessToken');
      const user = await ApiServices.userDetails(accessToken || '');
      const [firstName, ...lastName] = (user?.data?.name || '').split(' ');

      response = await ApiServices.scheduleMeeting(accessToken, {
        meeting_name: 'Quick Meeting',
        agenda: '',
        passcode: '123456',
        ...toMeetingDateTime(new Date()),
        timezone: RNLocalize.getTimeZone(),
        instructions: 'Team call, join as soon as possible',
        is_show_portal: 0,
        options: ['ALLOW_GUEST', 'JOIN_ANYTIME'],
        hostusers: [
          {
            first_name: firstName,
            last_name: lastName.join(' '),
            email: user?.data?.email,
          },
        ],
      });
      if (!response?.success) {
        throw new Error(
          response?.message || 'The meeting could not be created',
        );
      }
      await showCreatedMeeting(response.data);
    } catch (error) {
      console.log('Instant meeting', error);
      Alert.alert(
        'Could not create the meeting',
        response?.message || String(error?.message || error),
      );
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
          <Text style={styles.cardTitle}>Access token needed</Text>
          <Text style={styles.cardSubtitle}>
            Get an access token on the Home page first.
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

      <ScheduleMeetingForm onScheduled={showCreatedMeeting} />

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
