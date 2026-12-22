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

export const MORE_SCREENS = [
  {key: 'Contacts', title: 'Contacts'},
  {key: 'Recordings', title: 'Recordings'},
  {key: 'Webinars', title: 'Webinars'},
  {key: 'Settings', title: 'Settings'},
];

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
