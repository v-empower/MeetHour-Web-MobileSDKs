import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';
import 'package:MeetHourSDKTest/widgets/connected_page.dart';

/// Notifications: inbox with unread badges, mark read, settings.
class NotificationsPage extends StatefulWidget {
  const NotificationsPage({super.key});

  @override
  State<NotificationsPage> createState() => _NotificationsPageState();
}

class _NotificationsPageState extends State<NotificationsPage> with ConnectedLoad {
  List<Map<String, dynamic>> _rows = [];
  final Map<String, bool> _settings = {
    'email_notification': true,
    'push_notification': true,
    'sms_notification': false,
    'participant_notify_email': true,
  };
  static const _labels = {
    'email_notification': 'E-mail notifications',
    'push_notification': 'Push notifications',
    'sms_notification': 'SMS notifications',
    'participant_notify_email': 'E-mail me when participants join',
  };

  static bool _unread(Map<String, dynamic> n) => !truthy(firstOf(n, const ['is_read', 'read']));

  @override
  Future<void> load() async {
    const params = {'limit': 50, 'page': 1};
    final r = await session.run(
        'notifications.notificationCentre', params, (c) => c.notifications.notificationCentre(params));
    if (mounted) setState(() => _rows = listFrom(r, const ['notifications']));
  }

  Future<void> _markRead(List<dynamic> ids) {
    final params = {'ids': ids, 'all': ids.isEmpty ? 1 : 0};
    return act('Marked as read.',
        () => session.run('notifications.markNotificationsRead', params, (c) => c.notifications.markNotificationsRead(params)));
  }

  Future<void> _saveSettings() {
    final params = {for (final e in _settings.entries) e.key: e.value ? 1 : 0};
    return act('Notification settings saved.',
        () => session.run('notifications.saveNotificationSettings', params,
            (c) => c.notifications.saveNotificationSettings(params)),
        reloadAfter: false);
  }

  @override
  Widget build(BuildContext context) {
    final unread = _rows.where(_unread).length;
    return AppPage(
      icon: Icons.notifications_none,
      title: 'Notifications',
      subtitle: 'What Meet Hour has told you.',
      sdkMethods: const [
        'notifications.notificationCentre',
        'notifications.markNotificationsRead',
        'notifications.saveNotificationSettings',
      ],
      onRefresh: session.isConnected ? reload : null,
      children: [
        if (!session.isConnected)
          const ConnectFirstCard()
        else ...[
          if (error != null) AppAlert(error!),
          AppCard(
            padding: 0,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 8, 4),
                child: Row(children: [
                  const AppCardTitle('Inbox'),
                  const SizedBox(width: 8),
                  if (unread > 0)
                    StatusBadge('$unread unread', color: AppColors.warning, background: AppColors.warningSoft),
                  const Spacer(),
                  TextButton(onPressed: unread == 0 ? null : () => _markRead(const []), child: const Text('Mark all read')),
                ]),
              ),
              if (loading && _rows.isEmpty) const LoadingBlock(),
              if (!loading && _rows.isEmpty && error == null)
                const EmptyState('Nothing new. Meet Hour tells you here about meetings, recordings and billing.',
                    icon: Icons.notifications_none),
              for (final n in _rows) ...[
                ListTile(
                  leading: Icon(_unread(n) ? Icons.circle : Icons.circle_outlined,
                      size: 12, color: _unread(n) ? AppColors.accent : AppColors.placeholder),
                  title: Text(textOf(firstOf(n, const ['title', 'subject', 'type'])),
                      style: TextStyle(fontWeight: _unread(n) ? FontWeight.w700 : FontWeight.w400)),
                  subtitle: Text([
                    textOf(firstOf(n, const ['message', 'body', 'description']), ''),
                    formatWhen(firstOf(n, const ['created_at', 'date'])),
                  ].where((s) => s.isNotEmpty && s != '—').join('\n')),
                  isThreeLine: true,
                  trailing: _unread(n)
                      ? TextButton(onPressed: () => _markRead([n['id']]), child: const Text('Mark read'))
                      : null,
                ),
                const Divider(height: 1),
              ],
            ]),
          ),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const AppCardTitle('Settings'),
              for (final e in _labels.entries)
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _settings[e.key]!,
                  title: Text(e.value),
                  onChanged: (v) => setState(() => _settings[e.key] = v),
                ),
              const SizedBox(height: 8),
              ElevatedButton(onPressed: _saveSettings, child: const Text('Save settings')),
            ]),
          ),
        ],
      ],
    );
  }
}
