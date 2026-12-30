import React from 'react';
import {Modal, StyleSheet, Text, View} from 'react-native';
import ButtonComponent from './ButtonComponent';
import {colors} from '../styles/styles';

function Detail({label, value}) {
  if (!value) {
    return null;
  }

  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} selectable>
        {value}
      </Text>
    </View>
  );
}

/** Shown after a meeting was created. */
const ModalView = ({open, setOpen, popupFields, setSelectedScreen}) => {
  const close = () => setOpen(false);

  return (
    <Modal
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={open}
      onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>✓</Text>
          </View>
          <Text style={styles.title}>Meeting created</Text>

          <Detail label="Meeting ID" value={popupFields?.meeting_id} />
          <Detail label="Passcode" value={popupFields?.passcode} />
          <Detail label="Join link" value={popupFields?.joinURL} />

          <ButtonComponent
            title="Choose how to join"
            onPress={() => {
              close();
              setSelectedScreen('JoinMeeting');
            }}
          />
          <ButtonComponent title="Close" variant="ghost" onPress={close} />
        </View>
      </View>
    </Modal>
  );
};

export default ModalView;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  sheet: {
    borderRadius: 16,
    padding: 20,
    backgroundColor: colors.card,
  },
  badge: {
    alignSelf: 'center',
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.successSoft,
  },
  badgeText: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.success,
  },
  title: {
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginTop: 12,
    marginBottom: 8,
  },
  detail: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  detailValue: {
    fontSize: 16,
    color: colors.text,
    marginTop: 2,
  },
});
