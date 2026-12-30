import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors} from '../styles/styles';

/** The four main screens; the rest are under More (same order as the web examples' sidebar). */
export const MAIN_TABS = [
  {key: 'HomePage', title: 'Home'},
  {key: 'Meetings', title: 'Meetings'},
  {key: 'ScheduleMeeting', title: 'Schedule'},
  {key: 'JoinMeeting', title: 'Join'},
];

/** Everything else, grouped like the web examples' sidebar sections. */
export const MORE_SECTIONS = [
  {title: 'Start', screens: [{key: 'Settings', title: 'Settings', subtitle: 'Token backend and connection'}]},
  {
    title: 'People',
    screens: [
      {key: 'Contacts', title: 'Contacts', subtitle: 'People you can invite'},
      {key: 'Hosts', title: 'Hosts', subtitle: 'Licensed hosts and permissions'},
    ],
  },
  {
    title: 'Content',
    screens: [
      {key: 'Recordings', title: 'Recordings', subtitle: 'Cloud recordings'},
      {key: 'Transcriptions', title: 'Transcriptions', subtitle: 'Transcripts and quota'},
    ],
  },
  {title: 'Insights', screens: [{key: 'Analytics', title: 'Analytics', subtitle: 'Usage, meetings and feedback'}]},
  {title: 'Webinars', screens: [{key: 'Webinars', title: 'Webinars', subtitle: 'Registration, panelists, audience'}]},
  {
    title: 'Account',
    screens: [
      {key: 'Subscription', title: 'Subscription', subtitle: 'Plan, licences and billing'},
      {key: 'Notifications', title: 'Notifications', subtitle: 'Inbox and settings'},
    ],
  },
  {
    title: 'Developer',
    screens: [
      {key: 'Webhooks', title: 'Webhooks', subtitle: 'Receiver URL and events'},
      {key: 'ApiExplorer', title: 'API Explorer', subtitle: 'Call any endpoint'},
    ],
  },
];

export const MORE_SCREENS = MORE_SECTIONS.flatMap(section => section.screens);

/** Bottom tabs. Its padding keeps it above the home indicator / navigation bar. */
export default function TabBar({selected, onSelect}) {
  const insets = useSafeAreaInsets();
  const inMore = MORE_SCREENS.some(screen => screen.key === selected);
  const tabs = [...MAIN_TABS, {key: 'More', title: 'More'}];

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          paddingLeft: insets.left + 6,
          paddingRight: insets.right + 6,
        },
      ]}>
      {tabs.map(tab => {
        const active = tab.key === selected || (tab.key === 'More' && inMore);

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{selected: active}}
            onPress={() => onSelect(tab.key)}
            style={({pressed}) => [
              styles.tab,
              active && styles.tabActive,
              pressed && !active && styles.tabPressed,
            ]}>
            <Text
              numberOfLines={1}
              style={[styles.label, active && styles.labelActive]}>
              {tab.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingTop: 8,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginHorizontal: 3,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tabActive: {
    backgroundColor: colors.primarySoft,
  },
  tabPressed: {
    backgroundColor: colors.background,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  labelActive: {
    color: colors.primary,
  },
});
