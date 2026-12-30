import React, {useCallback, useEffect, useState} from 'react';
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {SelectList} from 'react-native-dropdown-select-list';
import * as RNLocalize from 'react-native-localize';
import {describeError, run} from '../services/session';
import ButtonComponent from './ButtonComponent';
import {SectionHeader} from './ui';
import MeetingToolsField, {DEFAULT_TOOLS, meetingToolParams} from './MeetingTools';
import styles, {colors, selectListStyles} from '../styles/styles';
import {
  formatDate,
  formatTime,
  personName,
  toMeetingDateTime,
} from '../utils/meeting';

/** In 30 minutes, rounded to the next 5 minutes. */
function defaultStart() {
  const date = new Date(Date.now() + 30 * 60 * 1000);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);

  return date;
}

/** The people picked for a list, shown as removable chips. */
function Chips({ids, contacts, onRemove}) {
  if (ids.length === 0) {
    return null;
  }

  return (
    <View style={local.chips}>
      {ids.map(id => (
        <View key={id} style={local.chip}>
          <Text style={local.chipText} numberOfLines={1}>
            {contacts.find(contact => contact.key === id)?.name || id}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove"
            hitSlop={8}
            onPress={() => onRemove(id)}
            style={local.chipRemove}>
            <Text style={local.chipRemoveText}>×</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** A dropdown that adds the picked contact to a list, then clears itself. */
function ContactPicker({placeholder, contacts, onAdd}) {
  const [resetKey, setResetKey] = useState(0);

  return (
    <SelectList
      key={resetKey}
      {...selectListStyles}
      placeholder={placeholder}
      searchPlaceholder="Search contacts"
      notFoundText="No contacts found"
      data={contacts}
      save="key"
      setSelected={key => {
        if (key !== undefined && key !== '') {
          onAdd(key);
          setResetKey(value => value + 1);
        }
      }}
    />
  );
}

const ScheduleMeetingForm = ({onScheduled}) => {
  const [meetingName, setMeetingName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [start, setStart] = useState(defaultStart);
  const [androidPicker, setAndroidPicker] = useState(null); // 'date' | 'time' | null
  const [timezones, setTimezones] = useState([]);
  const [timezone, setTimezone] = useState(RNLocalize.getTimeZone());
  const [contacts, setContacts] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [moderators, setModerators] = useState([]);
  const [contactsError, setContactsError] = useState('');
  const [timezonesError, setTimezonesError] = useState('');
  const [isLoadingContacts, setIsLoadingContacts] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [tools, setTools] = useState(DEFAULT_TOOLS);

  const loadContacts = useCallback(async () => {
    setIsLoadingContacts(true);
    setContactsError('');
    try {
      const loadedContacts = [];
      const seenIds = new Set();
      const pageSize = 10;
      for (let page = 1; page <= 100; page += 1) {
        const params = {exclude_hosts: 0, limit: pageSize, page};
        const response = await run('contacts.listContacts', params, c =>
          c.contacts.listContacts(params),
        );
        if (!Array.isArray(response?.contacts)) {
          throw new Error(
            response?.message || 'The contacts response was invalid.',
          );
        }
        const pageContacts = response.contacts.filter(
          contact => contact?.id !== undefined && contact?.id !== null,
        );
        const newContacts = pageContacts.filter(contact => {
          const id = String(contact.id);
          if (seenIds.has(id)) {
            return false;
          }
          seenIds.add(id);
          return true;
        });
        loadedContacts.push(...newContacts);
        if (pageContacts.length < pageSize || newContacts.length === 0) {
          break;
        }
      }
      const loaded = loadedContacts
        .map(contact => ({
          key: contact.id,
          name: personName(contact, contact.email),
          value: `${personName(contact, contact.email)} (${contact.email || ''})`,
        }));
      setContacts(loaded);
      if (loaded.length === 0) {
        setContactsError('No contacts found in this Meet Hour account.');
      }
    } catch (error) {
      setContacts([]);
      setContactsError(describeError(error));
    } finally {
      setIsLoadingContacts(false);
    }
  }, []);

  const loadTimezones = useCallback(async () => {
    setTimezonesError('');
    try {
      const response = await run('utility.getTimezones', {}, c =>
        c.utility.getTimezones({}),
      );
      if (!Array.isArray(response?.timezones)) {
        throw new Error(response?.message || 'The time zone response was invalid.');
      }
      setTimezones(response.timezones);
      if (response.timezones.length === 0) {
        setTimezonesError('No time zones were returned.');
      }
    } catch (error) {
      setTimezonesError(describeError(error));
    }
  }, []);

  useEffect(() => {
    loadTimezones();
    loadContacts();
  }, [loadContacts, loadTimezones]);

  const deviceTimezone = timezones.find(
    item => item.value === timezone || item.key === timezone,
  );

  const changeDate = date =>
    setStart(
      new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        start.getHours(),
        start.getMinutes(),
      ),
    );
  const changeTime = date =>
    setStart(
      new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
        date.getHours(),
        date.getMinutes(),
      ),
    );

  const add = (list, setList) => id =>
    setList(list.includes(id) ? list : [...list, id]);
  const remove = (list, setList) => id =>
    setList(list.filter(item => item !== id));

  const submit = async () => {
    if (!meetingName.trim() || !passcode.trim() || !timezone) {
      Alert.alert(
        'Missing details',
        'Please enter a meeting name, a passcode and a time zone.',
      );
      return;
    }
    setIsLoading(true);
    let response;
    try {
      const params = {
        meeting_name: meetingName.trim(),
        passcode: passcode.trim(),
        ...toMeetingDateTime(start),
        duration_hr: 1,
        duration_min: 0,
        timezone,
        ...meetingToolParams(tools, ['ALLOW_GUEST']),
        is_show_portal: 1,
        send_calendar_invite: 1,
        attend: participants,
        hostusers: moderators,
      };
      response = await run('meetings.scheduleMeeting', params, c =>
        c.meetings.scheduleMeeting(params),
      );
      if (!response?.success) {
        throw new Error(
          response?.message || 'The meeting could not be scheduled',
        );
      }
      await onScheduled(response.data);
    } catch (error) {
      Alert.alert('Could not schedule the meeting', describeError(error));
    } finally {
      setIsLoading(false);
    }
  };

  const pickerField = (mode, text) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => setAndroidPicker(mode)}
      style={[styles.input, local.pickerField]}>
      <Text style={styles.inputText}>{text}</Text>
    </Pressable>
  );

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Schedule a meeting</Text>
      <Text style={styles.cardSubtitle}>
        Pick a time and invite people from your Meet Hour contacts. Moderators
        can start the meeting and manage it.
      </Text>

      <SectionHeader number={1} title="Basics" />
      <Text style={styles.label}>Meeting name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Weekly team call"
        placeholderTextColor={colors.placeholder}
        value={meetingName}
        onChangeText={setMeetingName}
      />

      <Text style={styles.label}>Passcode</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. 123456"
        placeholderTextColor={colors.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        value={passcode}
        onChangeText={setPasscode}
      />

      <SectionHeader number={2} title="When" kind="warning" />
      <View style={local.row}>
        <View style={local.column}>
          <Text style={styles.label}>Date</Text>
          {Platform.OS === 'ios' ? (
            <DateTimePicker
              value={start}
              mode="date"
              display="compact"
              themeVariant="light"
              minimumDate={new Date()}
              onChange={(_, date) => date && changeDate(date)}
              style={local.iosPicker}
            />
          ) : (
            pickerField('date', formatDate(start))
          )}
        </View>
        <View style={local.column}>
          <Text style={styles.label}>Time</Text>
          {Platform.OS === 'ios' ? (
            <DateTimePicker
              value={start}
              mode="time"
              display="compact"
              themeVariant="light"
              onChange={(_, date) => date && changeTime(date)}
              style={local.iosPicker}
            />
          ) : (
            pickerField('time', formatTime(start))
          )}
        </View>
      </View>
      {androidPicker ? (
        <DateTimePicker
          value={start}
          mode={androidPicker}
          is24Hour={false}
          minimumDate={androidPicker === 'date' ? new Date() : undefined}
          onChange={(event, date) => {
            const mode = androidPicker;
            setAndroidPicker(null);
            if (event.type === 'set' && date) {
              mode === 'date' ? changeDate(date) : changeTime(date);
            }
          }}
        />
      ) : null}

      <Text style={styles.label}>Time zone</Text>
      <SelectList
        key={deviceTimezone ? 'timezones' : 'loading'}
        {...selectListStyles}
        placeholder={timezone || 'Select a time zone'}
        searchPlaceholder="Search time zones"
        data={timezones}
        save="value"
        defaultOption={deviceTimezone}
        setSelected={value => {
          // Called with the key for the default option, and with the value otherwise.
          const item = timezones.find(
            zone => zone.value === value || zone.key === value,
          );
          if (item) {
            setTimezone(item.value);
          }
        }}
      />
      {timezonesError ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Could not load time zones: {timezonesError}
          </Text>
          <ButtonComponent
            title="Retry time zones"
            variant="ghost"
            onPress={loadTimezones}
          />
        </View>
      ) : null}

      <SectionHeader number={3} title="People" kind="success" />
      <Text style={styles.label}>Participants</Text>
      {contacts.length > 0 ? (
        <ContactPicker
          placeholder="Add participants"
          contacts={contacts}
          onAdd={add(participants, setParticipants)}
        />
      ) : (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            {isLoadingContacts
              ? 'Loading contacts…'
              : contactsError || 'No contacts are available to select.'}
          </Text>
          {!isLoadingContacts ? (
            <ButtonComponent
              title="Retry contacts"
              variant="ghost"
              onPress={loadContacts}
            />
          ) : null}
        </View>
      )}
      <Chips
        ids={participants}
        contacts={contacts}
        onRemove={remove(participants, setParticipants)}
      />

      <Text style={styles.label}>Moderators</Text>
      {contacts.length > 0 ? (
        <ContactPicker
          placeholder="Add moderators"
          contacts={contacts}
          onAdd={add(moderators, setModerators)}
        />
      ) : (
        <Text style={styles.cardSubtitle}>
          Contacts must load before moderators can be selected.
        </Text>
      )}
      <Chips
        ids={moderators}
        contacts={contacts}
        onRemove={remove(moderators, setModerators)}
      />

      <SectionHeader number={4} title="Options" kind="violet" />
      <MeetingToolsField tools={tools} onChange={setTools} />

      <ButtonComponent
        title="Schedule meeting"
        isLoading={isLoading}
        onPress={submit}
      />
    </View>
  );
};

const local = StyleSheet.create({
  row: {
    flexDirection: 'row',
    marginHorizontal: -6,
  },
  column: {
    flex: 1,
    paddingHorizontal: 6,
  },
  pickerField: {
    justifyContent: 'center',
  },
  iosPicker: {
    alignSelf: 'flex-start',
    marginLeft: -8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    paddingLeft: 12,
    paddingVertical: 4,
    marginRight: 8,
    marginBottom: 8,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
  },
  chipText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  chipRemove: {
    paddingHorizontal: 10,
  },
  chipRemoveText: {
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.primary,
  },
});

export default ScheduleMeetingForm;
