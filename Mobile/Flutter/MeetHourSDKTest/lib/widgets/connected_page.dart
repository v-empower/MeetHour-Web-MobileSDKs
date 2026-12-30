import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// A screen that loads its data once the app is connected, and again when asked.
mixin ConnectedLoad<T extends StatefulWidget> on State<T> {
  final MeetHourSession session = MeetHourSession.instance;
  bool loading = false;
  String? error;
  bool _wasConnected = false;

  /// Loads the screen's data. Throw to show the API's message.
  Future<void> load();

  @override
  void initState() {
    super.initState();
    session.addListener(_onSession);
    _onSession();
  }

  @override
  void dispose() {
    session.removeListener(_onSession);
    super.dispose();
  }

  void _onSession() {
    if (session.isConnected && !_wasConnected) reload();
    _wasConnected = session.isConnected;
    if (mounted) setState(() {});
  }

  Future<void> reload() async {
    if (!session.isConnected) return;
    setState(() {
      loading = true;
      error = null;
    });
    try {
      await load();
    } catch (e) {
      if (mounted) setState(() => error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  /// Runs an action, shows [done] or the API's message, then reloads.
  Future<void> act(String done, Future<void> Function() body, {bool reloadAfter = true}) async {
    try {
      await body();
      if (mounted) showMessage(context, done);
      if (reloadAfter) await reload();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }
}

/// The first map found under one of [keys] (also under `data`), or the response itself.
Map<String, dynamic> objFrom(dynamic json, List<String> keys) {
  if (json is! Map) return const <String, dynamic>{};
  for (final key in keys) {
    if (json[key] is Map) return Map<String, dynamic>.from(json[key] as Map);
    if (json['data'] is Map && json['data'][key] is Map) return Map<String, dynamic>.from(json['data'][key] as Map);
  }
  return Map<String, dynamic>.from(json);
}

/// The first non-empty value under one of [keys].
dynamic firstOf(Map<String, dynamic> map, List<String> keys) {
  for (final key in keys) {
    final v = map[key];
    if (v != null && '$v'.trim().isNotEmpty && '$v' != 'null') return v;
  }
  return null;
}

/// 1, true, "1", "yes" → true.
bool truthy(dynamic v) => v == true || v == 1 || v == '1' || v == 'true' || v == 'yes';

/// "First Last", or the e-mail.
String personName(Map<String, dynamic> m) {
  final name = '${textOf(firstOf(m, const ['first_name', 'firstname']), '')} '
          '${textOf(firstOf(m, const ['last_name', 'lastname']), '')}'
      .trim();
  return name.isNotEmpty ? name : textOf(firstOf(m, const ['name', 'email']));
}

/// A number with a label, as on the dashboard.
class StatTile extends StatelessWidget {
  const StatTile(this.label, this.value, {super.key, this.icon});

  final String label;
  final String value;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => Container(
        constraints: const BoxConstraints(minWidth: 150),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.border),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Row(mainAxisSize: MainAxisSize.min, children: [
            if (icon != null) ...[Icon(icon, size: 18, color: AppColors.primary), const SizedBox(width: 6)],
            Text(label, style: const TextStyle(color: AppColors.muted)),
          ]),
          const SizedBox(height: 6),
          Text(value, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700, color: AppColors.text)),
        ]),
      );
}
