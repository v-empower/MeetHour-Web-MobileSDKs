import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';

/// Reads a list out of an API response, whatever the key: `json['meetings']`, `json['data']['contacts']`...
List<Map<String, dynamic>> listFrom(dynamic json, List<String> keys) {
  dynamic value;
  for (final key in keys) {
    if (json is Map && json[key] is List) {
      value = json[key];
      break;
    }
    if (json is Map && json['data'] is Map && json['data'][key] is List) {
      value = json['data'][key];
      break;
    }
  }
  if (value == null && json is Map && json['data'] is List) value = json['data'];
  if (value is! List) return const <Map<String, dynamic>>[];
  return value.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
}

String textOf(dynamic value, [String fallback = '—']) {
  final text = value?.toString().trim() ?? '';
  return text.isEmpty || text == 'null' ? fallback : text;
}

int? intOf(dynamic value) => value == null ? null : int.tryParse(value.toString());

const _weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// Parses the API's "2026-12-23 10:00:00" (also ISO 8601).
DateTime? parseApiDate(dynamic value) => value == null ? null : DateTime.tryParse(value.toString().replaceFirst(' ', 'T'));

/// "Today", "Tomorrow" or "Tue, 23 Dec" (with the year when it isn't this year).
String formatDay(DateTime d, {DateTime? now}) {
  final today = now ?? DateTime.now();
  final day = DateTime(d.year, d.month, d.day);
  final diff = day.difference(DateTime(today.year, today.month, today.day)).inDays;
  if (diff == 0) return 'Today';
  if (diff == 1) return 'Tomorrow';
  if (diff == -1) return 'Yesterday';
  final base = '${_weekdays[d.weekday - 1]}, ${d.day} ${_months[d.month - 1]}';
  return d.year == today.year ? base : '$base ${d.year}';
}

/// "6:30 PM".
String formatTime(DateTime d) {
  final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
  return '$h:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'AM' : 'PM'}';
}

/// "Tue, 23 Dec · 10:00 AM" from the API's date, or the raw text when it can't be read.
String formatWhen(dynamic value) {
  final d = parseApiDate(value);
  return d == null ? textOf(value) : '${formatDay(d)} · ${formatTime(d)}';
}

/// The API's duration "1:30" (hours:minutes) as "1 h 30 min".
String formatDuration(dynamic value) {
  final parts = textOf(value, '').split(':');
  final h = int.tryParse(parts.first) ?? 0;
  final m = parts.length > 1 ? int.tryParse(parts[1]) ?? 0 : 0;
  if (h == 0 && m == 0) return textOf(value);
  return [if (h > 0) '$h h', if (m > 0) '$m min'].join(' ');
}

/// You organize (or co-host) this meeting: the API marks it `is_editable: 1`. Organizers archive or delete their
/// meetings; `meetings.cancelMeeting` is the invitee's decline, and the API answers 403 when the organizer calls it.
bool isOrganizer(Map<String, dynamic> meeting) => intOf(meeting['is_editable']) != 0;

/// Standard page: heading, content, and the "API calls on this page" panel at the bottom.
class AppPage extends StatelessWidget {
  const AppPage({
    super.key,
    required this.title,
    required this.subtitle,
    required this.children,
    this.sdkMethods = const <String>[],
    this.onRefresh,
    this.actions = const <Widget>[],
    this.icon,
  });

  /// The page's icon, shown in the header's chip.
  final IconData? icon;
  final String title;
  final String subtitle;
  final List<Widget> children;
  final List<String> sdkMethods;
  final Future<void> Function()? onRefresh;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final content = ListView(
      padding: const EdgeInsets.all(16),
      physics: const AlwaysScrollableScrollPhysics(),
      children: [
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1080),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AppPageHeading(title: title, subtitle: subtitle, icon: icon, actions: actions),
                ...children,
                if (sdkMethods.isNotEmpty) ApiCallsPanel(methods: sdkMethods),
              ],
            ),
          ),
        ),
      ],
    );
    return onRefresh == null ? content : RefreshIndicator(onRefresh: onRefresh!, child: content);
  }
}

/// Shown instead of a screen's content until the app is connected.
class ConnectFirstCard extends StatelessWidget {
  const ConnectFirstCard({super.key, this.onOpenHome});

  final VoidCallback? onOpenHome;

  @override
  Widget build(BuildContext context) => AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const AppCardTitle('Not connected'),
            const SizedBox(height: 4),
            const Text(
              'Connect to your token backend on the Home screen to load your Meet Hour data.',
              style: TextStyle(color: AppColors.muted, height: 1.4),
            ),
            if (onOpenHome != null) ...[
              const SizedBox(height: 12),
              OutlinedButton(onPressed: onOpenHome, child: const Text('Go to Home')),
            ],
          ],
        ),
      );
}

enum AlertKind { danger, warning, success, info }

class AppAlert extends StatelessWidget {
  const AppAlert(this.message, {super.key, this.kind = AlertKind.danger, this.action});

  final String message;
  final AlertKind kind;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color fg) = switch (kind) {
      AlertKind.danger => (AppColors.dangerSoft, AppColors.danger),
      AlertKind.warning => (AppColors.warningSoft, AppColors.warning),
      AlertKind.success => (AppColors.successSoft, AppColors.success),
      AlertKind.info => (AppColors.primarySoft, AppColors.primary),
    };
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(message, style: TextStyle(color: fg, height: 1.4)),
          if (action != null) ...[const SizedBox(height: 8), action!],
        ],
      ),
    );
  }
}

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.label, {super.key, this.color = AppColors.primary, this.background = AppColors.primarySoft});

  final String label;
  final Color color;
  final Color background;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(999)),
        child: Text(label, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600)),
      );
}

class EmptyState extends StatelessWidget {
  const EmptyState(this.message, {super.key, this.icon = Icons.inbox_outlined});

  final String message;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 32),
        child: Column(
          children: [
            Icon(icon, size: 40, color: AppColors.placeholder),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.muted)),
          ],
        ),
      );
}

class LoadingBlock extends StatelessWidget {
  const LoadingBlock({super.key});

  @override
  Widget build(BuildContext context) => const Padding(
        padding: EdgeInsets.symmetric(vertical: 32),
        child: Center(child: CircularProgressIndicator(semanticsLabel: 'Loading')),
      );
}

/// Label / value rows, like `.mh-kv` in the web kit.
class KeyValueList extends StatelessWidget {
  const KeyValueList(this.rows, {super.key});

  final List<(String, String)> rows;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          for (final (label, value) in rows)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    width: 130,
                    child: Text(label, style: const TextStyle(color: AppColors.muted, fontSize: 14)),
                  ),
                  Expanded(
                    child: SelectableText(value,
                        style: const TextStyle(color: AppColors.text, fontSize: 14, fontWeight: FontWeight.w500)),
                  ),
                ],
              ),
            ),
        ],
      );
}

/// Segmented tabs like `.mh-tabs`.
class AppTabs extends StatelessWidget {
  const AppTabs({super.key, required this.labels, required this.selected, required this.onChanged});

  final List<String> labels;
  final int selected;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 16),
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.border),
        ),
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (var i = 0; i < labels.length; i++)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 2),
                  child: Semantics(
                    selected: i == selected,
                    button: true,
                    child: TextButton(
                      onPressed: () => onChanged(i),
                      style: TextButton.styleFrom(
                        backgroundColor: i == selected ? AppColors.primarySoft : Colors.transparent,
                        foregroundColor: i == selected ? AppColors.primary : AppColors.muted,
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)),
                      ),
                      child: Text(labels[i]),
                    ),
                  ),
                ),
            ],
          ),
        ),
      );
}

class CopyButton extends StatelessWidget {
  const CopyButton(this.value, {super.key, this.label = 'Copy'});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => TextButton.icon(
        onPressed: () async {
          await Clipboard.setData(ClipboardData(text: value));
          if (context.mounted) showMessage(context, 'Copied');
        },
        icon: const Icon(Icons.copy, size: 16),
        label: Text(label),
      );
}

void showMessage(BuildContext context, String message) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

/// Confirm dialog that says what will happen. Returns true when confirmed.
Future<bool> confirmAction(
  BuildContext context, {
  required String title,
  required String message,
  String confirmLabel = 'Confirm',
  bool destructive = true,
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
        TextButton(
          onPressed: () => Navigator.of(dialogContext).pop(true),
          style: TextButton.styleFrom(foregroundColor: destructive ? AppColors.danger : AppColors.primary),
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return result ?? false;
}

/// "API calls on this page": the SDK methods a screen uses, with the last raw request and response.
class ApiCallsPanel extends StatelessWidget {
  const ApiCallsPanel({super.key, required this.methods});

  final List<String> methods;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: MeetHourSession.instance,
        builder: (context, _) {
          final calls = MeetHourSession.instance.calls;
          ApiCallRecord? last;
          for (final call in calls) {
            if (methods.contains(call.method)) {
              last = call;
              break;
            }
          }
          return AppCard(
            padding: 4,
            child: Theme(
              data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
              child: ExpansionTile(
                title: const Text('API calls on this page',
                    style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.text)),
                childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [for (final m in methods) StatusBadge(m)],
                  ),
                  const SizedBox(height: 12),
                  if (last == null)
                    const Text('No call yet.', style: TextStyle(color: AppColors.muted))
                  else ...[
                    Text('Last call: ${last.method}', style: const TextStyle(fontWeight: FontWeight.w600)),
                    const SizedBox(height: 6),
                    const Text('Request', style: TextStyle(color: AppColors.muted, fontSize: 13)),
                    CodeBlock(last.requestJson),
                    const SizedBox(height: 6),
                    const Text('Response', style: TextStyle(color: AppColors.muted, fontSize: 13)),
                    CodeBlock(last.responseJson),
                  ],
                ],
              ),
            ),
          );
        },
      );
}

class CodeBlock extends StatelessWidget {
  const CodeBlock(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        constraints: const BoxConstraints(maxHeight: 260),
        margin: const EdgeInsets.only(top: 4),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: AppColors.codeBackground, borderRadius: BorderRadius.circular(8)),
        child: SingleChildScrollView(
          child: SelectableText(
            text,
            style: const TextStyle(color: AppColors.codeText, fontFamily: 'monospace', fontSize: 12),
          ),
        ),
      );
}
