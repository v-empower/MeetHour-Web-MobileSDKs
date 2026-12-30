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
        source={require('../images/meethour_logo_white.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Meet Hour"
      />
      <Text style={styles.subtitle}>SDK example · React Native</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    backgroundColor: colors.primary,
  },
  logo: {
    // The proportions of the Meet Hour logo (meethour.io/img/logo/logo-white.svg).
    width: 134,
    height: 24,
  },
  subtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
  },
});
