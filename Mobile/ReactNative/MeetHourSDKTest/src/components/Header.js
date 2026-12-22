import React from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors} from '../styles/styles';

/** Top bar. Its padding keeps it below the status bar / notch. */
export default function Header() {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + 12,
          paddingLeft: insets.left + 16,
          paddingRight: insets.right + 16,
        },
      ]}>
      <Image
        source={require('../images/MeetHour_logo.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Meet Hour"
      />
      <Text style={styles.subtitle}>React Native SDK example</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  logo: {
    // The same proportions as the logo file (1266 x 286), so the rounded
    // corners sit on the edges of its blue background.
    width: 133,
    height: 30,
    borderRadius: 6,
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
  },
});
