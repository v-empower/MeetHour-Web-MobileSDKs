import React, {useCallback, useEffect, useState} from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MeetHour, {ApiServices} from 'react-native-meet-hour-sdk';
import ButtonComponent from '../components/ButtonComponent';
import LoaderComponent from '../components/LoaderComponent';
import styles, {colors} from '../styles/styles';
import {meetingIdFrom, personName} from '../utils/meeting';

const SERVER_URL = 'https://meethour.io';

/**
 * Who you can join the meeting as: the organizer and the moderators join as
 * moderators, the invited contacts as participants, and anyone as a guest
 * (without a JWT token, like someone opening the meeting link).
 */
function joinOptionsFor(response) {
  const hosts = Array.isArray(response?.meeting?.hosts)
    ? response.meeting.hosts
    : [];
  const hostIds = hosts.map(host => String(host.id));
  const attendees = (
    Array.isArray(response?.meeting_attendees) ? response.meeting_attendees : []
  ).filter(
    attendee => !hostIds.includes(String(attendee.contact_id)), // Already listed as a moderator.
  );

  return [
    // No contact ID: the JWT is for the organizer / account owner.
    {
      key: 'organizer',
      title: response?.organizer?.name || 'Organizer',
      role: 'Organizer · Moderator',
      withToken: true,
    },
    ...hosts.map(host => ({
      key: `host-${host.id}`,
      title: personName(host, 'Moderator'),
      role: 'Moderator',
      withToken: true,
      contactId: host.id,
    })),
    ...attendees.map(attendee => ({
      key: `attendee-${attendee.id}`,
      title: personName(attendee, 'Participant'),
      role: 'Participant',
      withToken: true,
      contactId: attendee.contact_id,
    })),
    {
      key: 'guest',
      title: 'Guest',
      role: 'Joins without logging in',
      withToken: false,
    },
  ];
}

export default function JoinMeeting({
  setSelectedScreen,
  onShowMeeting,
  initialMeetingId,
}) {
  const [accessToken, setAccessToken] = useState(null);
  const [isStarting, setIsStarting] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [meetingIdText, setMeetingIdText] = useState('');
  const [meeting, setMeeting] = useState(null); // { id, pcode, options }
  const [selectedKey, setSelectedKey] = useState(null);

  const loadMeeting = useCallback(async (token, id) => {
    setIsLoading(true);
    setMeeting(null);
    let response;
    try {
      response = await ApiServices.viewMeeting(token, {meeting_id: id});
      if (!response?.meeting) {
        throw new Error(response?.message || 'Meeting not found');
      }
      const options = joinOptionsFor(response);
      await AsyncStorage.setItem('meetingId', id);
      setMeeting({id, pcode: response.meeting.pcode, options});
      setSelectedKey(options[0].key);
    } catch (error) {
      console.log('View meeting', error);
      setMeeting(null);
      Alert.alert(
        'Could not load the meeting',
        response?.message || String(error?.message || error),
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  // The meeting just created on the Schedule page is remembered as 'meetingId'.
  useEffect(() => {
    (async () => {
      const token = await AsyncStorage.getItem('accessToken');
      const savedId = await AsyncStorage.getItem('meetingId');
      setAccessToken(token);
      const meetingId = initialMeetingId || savedId;
      if (token && meetingId) {
        setMeetingIdText(meetingId);
        await loadMeeting(token, meetingId);
      }
      setIsStarting(false);
    })();
  }, [initialMeetingId, loadMeeting]);

  const join = async () => {
    const option = meeting.options.find(item => item.key === selectedKey);
    let token;

    if (option.withToken) {
      setIsJoining(true);
      let response;
      try {
        const body = {meeting_id: meeting.id};
        if (option.contactId !== undefined && option.contactId !== null) {
          body.contact_id = option.contactId;
        }
        response = await ApiServices.generateJwt(accessToken, body);
        token = response?.jwt;
        if (!token) {
          throw new Error(response?.message || 'No token received');
        }
      } catch (error) {
        console.log('Generate JWT', error);
        Alert.alert(
          'Could not join',
          response?.message || String(error?.message || error),
        );
        return;
      } finally {
        setIsJoining(false);
      }
    }

    const conferenceOptions = {
      room: meeting.id,
      serverUrl: SERVER_URL,
      pcode: meeting.pcode,
      prejoinPageEnabled: true, // Set to false to skip the prejoin page.
      disableInviteFunctions: true, // Hides the invite functions in the meeting.
      ...(token ? {token} : {}),
    };

    if (Platform.OS === 'android') {
      // Opens the meeting in its own screen (recommended on Android, needed for
      // screen sharing). Resolves when the meeting ends.
      await MeetHour.launchMeetHourView(conferenceOptions);
    } else {
      // Shows the meeting in a MeetHourView inside this app (see App.js).
      onShowMeeting(conferenceOptions);
    }
  };

  const reset = async () => {
    await AsyncStorage.removeItem('meetingId');
    setMeeting(null);
    setMeetingIdText('');
  };

  if (isStarting || isLoading) {
    return (
      <LoaderComponent label={isLoading ? 'Loading the meeting…' : undefined} />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.pageTitle}>Join</Text>
      <Text style={styles.pageIntro}>
        Pick a meeting, then choose who you join as.
      </Text>

      {!accessToken ? (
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
      ) : meeting ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Join as</Text>
          <Text style={styles.cardSubtitle}>Meeting ID {meeting.id}</Text>

          <View accessibilityRole="radiogroup" style={local.options}>
            {meeting.options.map(option => {
              const checked = option.key === selectedKey;

              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="radio"
                  accessibilityState={{checked}}
                  onPress={() => setSelectedKey(option.key)}
                  style={[local.option, checked && local.optionChecked]}>
                  <View style={[local.radio, checked && local.radioChecked]}>
                    {checked ? <View style={local.radioDot} /> : null}
                  </View>
                  <View style={local.optionText}>
                    <Text style={local.optionTitle}>{option.title}</Text>
                    <Text style={local.optionRole}>{option.role}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <ButtonComponent
            title="Join meeting"
            isLoading={isJoining}
            onPress={join}
          />
          <ButtonComponent
            title="Join another meeting"
            variant="ghost"
            onPress={reset}
          />
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Which meeting?</Text>
          <Text style={styles.cardSubtitle}>
            Enter a meeting ID or link, or create a meeting on the Schedule
            page.
          </Text>

          <Text style={styles.label}>Meeting ID or link</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. MHR123456789"
            placeholderTextColor={colors.placeholder}
            autoCapitalize="characters"
            autoCorrect={false}
            value={meetingIdText}
            onChangeText={setMeetingIdText}
            returnKeyType="go"
            onSubmitEditing={() =>
              meetingIdText.trim() &&
              loadMeeting(accessToken, meetingIdFrom(meetingIdText))
            }
          />

          <ButtonComponent
            title="Continue"
            disabled={!meetingIdText.trim()}
            onPress={() =>
              loadMeeting(accessToken, meetingIdFrom(meetingIdText))
            }
          />
          <ButtonComponent
            title="Schedule a meeting"
            variant="ghost"
            onPress={() => setSelectedScreen('ScheduleMeeting')}
          />
        </View>
      )}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  options: {
    marginTop: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  optionChecked: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.placeholder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  radioChecked: {
    borderColor: colors.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  optionText: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  optionRole: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
});
