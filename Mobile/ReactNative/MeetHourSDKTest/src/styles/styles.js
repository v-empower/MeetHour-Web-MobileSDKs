import {Platform, StyleSheet} from 'react-native';

// The Meet Hour dashboard's palette (the same as the Flutter example's AppColors).
export const colors = {
  primary: '#4B6790',
  primaryDark: '#3D5577',
  primarySoft: '#E6EDF7',
  accent: '#395EC1',
  deep: '#15329A',
  light: '#E6F3FF',
  background: '#F1F5F9',
  card: '#FFFFFF',
  border: '#D8DEE8',
  divider: '#E8EDF4',
  text: '#1E293B',
  muted: '#5B6678',
  placeholder: '#8391A5',
  success: '#3F5C04',
  successSoft: '#EEF7D9',
  warning: '#8A4600',
  warningSoft: '#FFEFD9',
  danger: '#A61B1B',
  dangerSoft: '#FFE3E3',
  violet: '#5B3DB0',
  violetSoft: '#EFEAFB',
  codeBackground: '#1F2A3D',
  codeText: '#E2E8F0',
  white: '#FFFFFF',
};

const styles = StyleSheet.create({
  page: {
    padding: 16,
    paddingBottom: 32,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
  },
  pageIntro: {
    fontSize: 15,
    color: colors.muted,
    lineHeight: 21,
    marginTop: 4,
    marginBottom: 16,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  cardSubtitle: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.white,
  },
  inputText: {
    fontSize: 16,
    color: colors.text,
  },
  code: {
    fontFamily: Platform.select({ios: 'Menlo', default: 'monospace'}),
    fontSize: 13,
    color: colors.text,
  },
  notice: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 14,
    backgroundColor: colors.warningSoft,
  },
  noticeText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.warning,
  },
  meetHourViewContainer: {
    flex: 1,
  },
});

/** Styles for the dropdowns (react-native-dropdown-select-list), to match the inputs. */
export const selectListStyles = {
  boxStyles: {
    minHeight: 48,
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  inputStyles: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
  },
  dropdownStyles: {
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  dropdownTextStyles: {
    fontSize: 15,
    color: colors.text,
  },
};

export default styles;
