import React, {useState} from 'react';
import type {ReactNode} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {KeyboardTypeOptions} from 'react-native';
import styles, {colors} from '../styles/styles';
import {useSession} from '../services/session';

/** Standard screen: header card (icon chip, title, subtitle), content and the "API calls on this screen" panel. */
export function Page({
  title,
  subtitle,
  icon,
  sdkMethods = [],
  onRefresh,
  right,
  children,
}: {
  title: string;
  subtitle: string;
  /** One or two characters for the 48 px icon chip; defaults to the title's first letter. */
  icon?: string;
  sdkMethods?: string[];
  onRefresh?: () => Promise<void> | void;
  right?: ReactNode;
  children?: ReactNode;
}) {
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await onRefresh();
              setRefreshing(false);
            }}
          />
        ) : undefined
      }>
      <View style={ui.header}>
        <View style={ui.chip} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={ui.chipText}>{icon ?? title.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={ui.flex}>
          <Text accessibilityRole="header" style={styles.pageTitle}>
            {title}
          </Text>
          <Text style={styles.pageIntro}>{subtitle}</Text>
        </View>
        {right}
      </View>
      {children}
      {sdkMethods.length ? <ApiCallsPanel methods={sdkMethods} /> : null}
    </ScrollView>
  );
}

export function Card({children, flush = false}: {children: ReactNode; flush?: boolean}) {
  return <View style={[styles.card, flush && ui.flush]}>{children}</View>;
}

export function CardTitle({children}: {children: ReactNode}) {
  return <Text style={styles.cardTitle}>{children}</Text>;
}

type AlertKind = 'danger' | 'warning' | 'success' | 'info';
const alertColors: Record<AlertKind, [string, string]> = {
  danger: [colors.dangerSoft, colors.danger],
  warning: [colors.warningSoft, colors.warning],
  success: [colors.successSoft, colors.success],
  info: [colors.primarySoft, colors.primary],
};

export function Notice({message, kind = 'danger'}: {message: string; kind?: AlertKind}) {
  const [bg, fg] = alertColors[kind];
  return (
    <View accessibilityRole="alert" style={[ui.notice, {backgroundColor: bg}]}>
      <Text style={[ui.noticeText, {color: fg}]}>{message}</Text>
    </View>
  );
}

type BadgeKind = 'primary' | 'success' | 'warning' | 'danger' | 'violet' | 'muted';
const badgeColors: Record<BadgeKind, [string, string]> = {
  primary: [colors.primarySoft, colors.primary],
  success: [colors.successSoft, colors.success],
  warning: [colors.warningSoft, colors.warning],
  danger: [colors.dangerSoft, colors.danger],
  violet: [colors.violetSoft, colors.violet],
  muted: [colors.divider, colors.muted],
};

export function Badge({label, kind = 'primary'}: {label: string; kind?: BadgeKind}) {
  const [bg, fg] = badgeColors[kind];
  return (
    <View style={[ui.badge, {backgroundColor: bg}]}>
      <Text style={[ui.badgeText, {color: fg}]}>{label}</Text>
    </View>
  );
}

/** A numbered section heading, as in the Schedule design. */
export function SectionHeader({number, title, kind = 'primary'}: {number: number; title: string; kind?: BadgeKind}) {
  const [bg, fg] = badgeColors[kind];
  return (
    <View style={ui.section}>
      <View style={[ui.sectionNumber, {backgroundColor: bg}]}>
        <Text style={[ui.sectionNumberText, {color: fg}]}>{number}</Text>
      </View>
      <Text style={ui.sectionTitle}>{title}</Text>
    </View>
  );
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Parses the API's "2026-12-23 10:00:00" (also ISO 8601). */
export function parseApiDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(String(value).replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}

/** "Today", "Tomorrow", "Yesterday" or "Tue, 23 Dec". */
export function formatDay(d: Date, now = new Date()): string {
  const day = (x: Date) => Math.round(new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime() / 86400000);
  const diff = day(d) - day(now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "6:30 PM". */
export function formatTime(d: Date): string {
  const h = d.getHours() % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** The API's "1:30" (hours:minutes) as "1 h 30 min". */
export function formatDuration(value: unknown): string {
  const [h, m] = String(value ?? '').split(':').map(n => parseInt(n, 10) || 0);
  if (!h && !m) return '';
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

export function Empty({message}: {message: string}) {
  return <Text style={ui.empty}>{message}</Text>;
}

export function Loading() {
  return (
    <View style={ui.loading}>
      <ActivityIndicator color={colors.primary} accessibilityLabel="Loading" />
    </View>
  );
}

/** Segmented tabs, like `.mh-tabs` in the web kit. */
export function Tabs({labels, selected, onChange}: {labels: string[]; selected: number; onChange: (i: number) => void}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={ui.tabs} contentContainerStyle={ui.tabsInner}>
      {labels.map((label, i) => (
        <Pressable
          key={label}
          accessibilityRole="tab"
          accessibilityState={{selected: i === selected}}
          onPress={() => onChange(i)}
          style={[ui.tab, i === selected && ui.tabActive]}>
          <Text style={[ui.tabText, i === selected && ui.tabTextActive]}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Label / value rows, like `.mh-kv`. */
export function KeyValue({rows}: {rows: [string, unknown][]}) {
  return (
    <View>
      {rows.map(([label, value]) => (
        <View key={label} style={ui.kvRow}>
          <Text style={ui.kvLabel}>{label}</Text>
          <Text selectable style={ui.kvValue}>
            {text(value)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A tappable list row with an optional right-hand action. */
export function Row({
  title,
  subtitle,
  onPress,
  right,
}: {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={({pressed}) => [ui.row, pressed && onPress ? ui.rowPressed : null]}>
      <View style={ui.flex}>
        <Text style={ui.rowTitle}>{title}</Text>
        {subtitle ? <Text style={ui.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

export function LinkButton({title, onPress, danger = false}: {title: string; onPress: () => void; danger?: boolean}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={ui.link}>
      <Text style={[ui.linkText, danger && {color: colors.danger}]}>{title}</Text>
    </Pressable>
  );
}

export function ConnectFirst() {
  return (
    <Card>
      <CardTitle>Not connected</CardTitle>
      <Text style={styles.cardSubtitle}>
        Connect to your token backend on the Home screen to load your Meet Hour data.
      </Text>
    </Card>
  );
}

/** Confirm dialog that says what will happen. Resolves true when confirmed. */
export function confirm(title: string, message: string, confirmLabel = 'Confirm'): Promise<boolean> {
  return new Promise(resolve => {
    Alert.alert(title, message, [
      {text: 'Cancel', style: 'cancel', onPress: () => resolve(false)},
      {text: confirmLabel, style: 'destructive', onPress: () => resolve(true)},
    ]);
  });
}

export function text(value: unknown, fallback = '—'): string {
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s && s !== 'null' ? s : fallback;
}

/** "API calls on this screen": the SDK methods it uses, with the last raw request and response. */
export function ApiCallsPanel({methods}: {methods: string[]}) {
  const {calls} = useSession();
  const [open, setOpen] = useState(false);
  const last = calls.find(call => methods.includes(call.method));
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded: open}} onPress={() => setOpen(!open)}>
        <Text style={ui.panelTitle}>{open ? '▾' : '▸'} API calls on this screen</Text>
      </Pressable>
      {open ? (
        <View>
          <View style={ui.badges}>
            {methods.map(m => (
              <Badge key={m} label={m} />
            ))}
          </View>
          {last ? (
            <View>
              <Text style={ui.panelLabel}>Last call: {last.method}</Text>
              <Text style={ui.panelLabel}>Request</Text>
              <Text selectable style={ui.code}>
                {JSON.stringify(last.request, null, 2)}
              </Text>
              <Text style={ui.panelLabel}>Response</Text>
              <Text selectable style={ui.code}>
                {last.error ?? JSON.stringify(last.response, null, 2)}
              </Text>
            </View>
          ) : (
            <Empty message="No call yet." />
          )}
        </View>
      ) : null}
    </View>
  );
}

/** A labelled text input. */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline = false,
  mono = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  mono?: boolean;
}) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={keyboardType}
        multiline={multiline}
        style={[styles.input, multiline && ui.multiline, mono && styles.code]}
        value={value}
        onChangeText={onChangeText}
      />
    </View>
  );
}

/** A label with a switch, like a settings row. */
export function SwitchRow({label, value, onValueChange}: {label: string; value: boolean; onValueChange: (v: boolean) => void}) {
  return (
    <View style={ui.switchRow}>
      <Text style={ui.switchLabel}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{true: colors.primary, false: colors.border}}
        thumbColor={colors.white}
      />
    </View>
  );
}

/** One choice out of a few, as chips (a phone-friendly select). */
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: {value: T; label: string}[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={ui.choices}>
        {options.map(option => {
          const selected = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{selected}}
              accessibilityLabel={label ? `${label}: ${option.label}` : option.label}
              onPress={() => onChange(option.value)}
              style={[ui.choice, selected && ui.choiceActive]}>
              <Text style={[ui.choiceText, selected && ui.choiceTextActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Stat tiles in a row ("12 Meetings"). */
export function Stats({items}: {items: [string, unknown][]}) {
  return (
    <View style={ui.stats}>
      {items.map(([label, value]) => (
        <View key={label} style={ui.stat}>
          <Text style={ui.statValue}>{text(value, '0')}</Text>
          <Text style={ui.statLabel}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Pretty JSON in the dark code style. */
export function Code({value}: {value: unknown}) {
  return (
    <Text selectable style={ui.code}>
      {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
    </Text>
  );
}

/** First value that is set, from a list of keys the API has used for the same thing. */
export function first(obj: any, keys: string[], fallback?: any): any {
  for (const key of keys) {
    if (obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return fallback;
}

/** An object out of a response, at a key, under `data`, or the response itself. */
export function objFrom(json: any, keys: string[]): any {
  if (!json || typeof json !== 'object') {
    return {};
  }
  for (const key of keys) {
    if (json[key] && typeof json[key] === 'object' && !Array.isArray(json[key])) {
      return json[key];
    }
    if (json.data?.[key] && typeof json.data[key] === 'object' && !Array.isArray(json.data[key])) {
      return json.data[key];
    }
  }
  return json.data && typeof json.data === 'object' && !Array.isArray(json.data) ? json.data : json;
}

/** 1 / "1" / true / "yes" as true. */
export function bool(value: unknown): boolean {
  return value === true || value === 1 || ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

/** Small layout helpers shared by the screens. */
export const layout = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center'},
  rowPadded: {flexDirection: 'row', alignItems: 'center', paddingVertical: 4},
  actions: {flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 8},
  flex: {flex: 1},
  mt8: {marginTop: 8},
  mv12: {marginVertical: 12},
  cardHead: {padding: 16, paddingBottom: 4},
  roleLabel: {width: 100, fontWeight: '600'},
  wrap: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
  gap8: {marginRight: 8},
  item: {paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
  itemTitle: {flex: 1, fontSize: 15, fontWeight: '600', color: colors.text},
  strong: {fontWeight: '700'},
  alignEnd: {alignItems: 'flex-end'},
});

const ui = StyleSheet.create({
  flex: {flex: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 16,
    paddingBottom: 0,
    marginBottom: 16,
  },
  chip: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    marginBottom: 16,
  },
  chipText: {color: colors.white, fontSize: 20, fontWeight: '700'},
  section: {flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 8},
  sectionNumber: {width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginRight: 10},
  sectionNumberText: {fontSize: 13, fontWeight: '700'},
  sectionTitle: {fontSize: 16, fontWeight: '700', color: colors.text},
  flush: {padding: 0, overflow: 'hidden'},
  notice: {borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 16},
  noticeText: {fontSize: 14, lineHeight: 20},
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginBottom: 6,
  },
  badgeText: {color: colors.primary, fontSize: 12, fontWeight: '600'},
  badges: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 10},
  empty: {color: colors.muted, textAlign: 'center', paddingVertical: 24},
  loading: {paddingVertical: 24},
  tabs: {marginBottom: 16, flexGrow: 0},
  tabsInner: {
    padding: 4,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tab: {paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9},
  tabActive: {backgroundColor: colors.primarySoft},
  tabText: {color: colors.muted, fontWeight: '600'},
  tabTextActive: {color: colors.primary},
  kvRow: {flexDirection: 'row', paddingVertical: 6},
  kvLabel: {width: 120, color: colors.muted, fontSize: 14},
  kvValue: {flex: 1, color: colors.text, fontSize: 14, fontWeight: '500'},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: {backgroundColor: colors.background},
  rowTitle: {fontSize: 15, fontWeight: '600', color: colors.text},
  rowSubtitle: {fontSize: 13, color: colors.muted, marginTop: 2},
  link: {paddingVertical: 6, paddingHorizontal: 4},
  linkText: {color: colors.primary, fontWeight: '600'},
  multiline: {minHeight: 96, textAlignVertical: 'top'},
  switchRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8},
  switchLabel: {flex: 1, fontSize: 15, color: colors.text, marginRight: 12},
  choices: {flexDirection: 'row', flexWrap: 'wrap'},
  choice: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    marginRight: 8,
    marginBottom: 8,
  },
  choiceActive: {backgroundColor: colors.primarySoft, borderColor: colors.primary},
  choiceText: {color: colors.muted, fontWeight: '600', fontSize: 14},
  choiceTextActive: {color: colors.primary},
  stats: {flexDirection: 'row', marginBottom: 16, marginHorizontal: -4},
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 12,
    marginHorizontal: 4,
  },
  statValue: {fontSize: 22, fontWeight: '700', color: colors.text},
  statLabel: {fontSize: 13, color: colors.muted, marginTop: 2},
  panelTitle: {fontSize: 15, fontWeight: '600', color: colors.text},
  panelLabel: {color: colors.muted, fontSize: 13, marginTop: 8},
  code: {
    ...StyleSheet.flatten(styles.code),
    color: colors.codeText,
    backgroundColor: colors.codeBackground,
    borderRadius: 8,
    padding: 10,
    marginTop: 4,
  },
});
