import React, {useState} from 'react';
import type {ReactNode} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import styles, {colors} from '../styles/styles';
import {useSession} from '../services/session';

/** Standard screen: heading, content and the "API calls on this screen" panel. */
export function Page({
  title,
  subtitle,
  sdkMethods = [],
  onRefresh,
  right,
  children,
}: {
  title: string;
  subtitle: string;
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

export function Badge({label}: {label: string}) {
  return (
    <View style={ui.badge}>
      <Text style={ui.badgeText}>{label}</Text>
    </View>
  );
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
});

const ui = StyleSheet.create({
  flex: {flex: 1},
  header: {flexDirection: 'row', alignItems: 'flex-start'},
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
