import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors} from '../styles/styles';

const TABS = [
  {key: 'HomePage', title: 'Home'},
  {key: 'ScheduleMeeting', title: 'Schedule'},
  {key: 'JoinMeeting', title: 'Join'},
];

/** Bottom tabs. Its padding keeps it above the home indicator / navigation bar. */
export default function TabBar({selected, onSelect}) {
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          paddingLeft: insets.left + 10,
          paddingRight: insets.right + 10,
        },
      ]}>
      {TABS.map(tab => {
        const active = tab.key === selected;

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
            <Text style={[styles.label, active && styles.labelActive]}>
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
    marginHorizontal: 6,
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
    fontSize: 15,
    fontWeight: '600',
    color: colors.muted,
  },
  labelActive: {
    color: colors.primary,
  },
});
