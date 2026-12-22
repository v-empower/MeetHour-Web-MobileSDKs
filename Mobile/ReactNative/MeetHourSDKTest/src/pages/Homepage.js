import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {ApiServices} from 'react-native-meet-hour-sdk';
import Description from '../components/Description';
import ButtonComponent from '../components/ButtonComponent';
import {CLIENT_ID, CLIENT_SECRET, USERNAME, PASSWORD} from '../constants/index';
import styles, {colors} from '../styles/styles';

const STEPS = [
  'Sign up at meethour.io for the Developer plan or higher. There is a 28-day free trial.',
  'In the Meet Hour dashboard, open the Developers menu.',
  'Copy your Client ID, Client Secret, API Key, email and password into src/constants/index.js.',
  'Tap "Get Access Token". The token is saved on this device and used for the Meet Hour API calls in this app.',
];

const hasCredentials = Boolean(
  CLIENT_ID && CLIENT_SECRET && USERNAME && PASSWORD,
);

const HomePage = ({setSelectedScreen}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('accessToken')
      .then(token => setHasToken(Boolean(token)))
      .catch(() => setHasToken(false));
  }, []);

  const getAccessToken = async () => {
    setIsLoading(true);
    try {
      const response = await ApiServices.login({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        username: USERNAME,
        password: PASSWORD,
      });
      if (!response?.access_token) {
        throw new Error(response?.message || 'No access token received');
      }
      await AsyncStorage.setItem('accessToken', response.access_token);
      setHasToken(true);
    } catch (error) {
      console.log('Get access token', error);
      Alert.alert(
        'Could not get the access token',
        'Please check the credentials in src/constants/index.js.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.pageTitle}>Welcome</Text>
      <Text style={styles.pageIntro}>
        This app shows how to schedule Meet Hour meetings and join them with the
        React Native SDK.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Connect your developer account</Text>
        <Description steps={STEPS} />

        {!hasCredentials ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              Add your credentials to src/constants/index.js and reload the app.
            </Text>
          </View>
        ) : null}

        <View style={[local.status, hasToken && local.statusDone]}>
          <View style={[local.dot, hasToken && local.dotDone]} />
          <Text style={[local.statusText, hasToken && local.statusTextDone]}>
            {hasToken ? 'Access token saved' : 'No access token yet'}
          </Text>
        </View>

        <ButtonComponent
          title={hasToken ? 'Get a new access token' : 'Get Access Token'}
          isLoading={isLoading}
          disabled={!hasCredentials}
          onPress={getAccessToken}
        />
        {hasToken ? (
          <ButtonComponent
            title="Next: schedule a meeting"
            variant="secondary"
            onPress={() => setSelectedScreen('ScheduleMeeting')}
          />
        ) : null}
      </View>
    </ScrollView>
  );
};

const local = StyleSheet.create({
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
