import React from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text} from 'react-native';
import {colors} from '../styles/styles';

/**
 * variant: 'primary' (filled), 'secondary' (light), 'danger' (light red) or 'ghost' (text only).
 */
export default function ButtonComponent({
  title,
  onPress,
  isLoading = false,
  disabled = false,
  variant = 'primary',
  style = undefined,
}) {
  const inactive = disabled || isLoading;
  const filled = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{disabled: inactive, busy: isLoading}}
      disabled={inactive}
      onPress={onPress}
      style={({pressed}) => [
        styles.base,
        styles[variant],
        pressed && !inactive && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}>
      {isLoading ? (
        <ActivityIndicator color={filled ? colors.white : colors.primary} />
      ) : (
        <Text style={[styles.text, !filled && styles.textAlt, variant === 'danger' && styles.textDanger]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 16,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.primarySoft,
  },
  danger: {
    backgroundColor: colors.dangerSoft,
  },
  ghost: {
    backgroundColor: 'transparent',
    marginTop: 4,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.white,
  },
  textAlt: {
    color: colors.primary,
  },
  textDanger: {
    color: colors.danger,
  },
});
