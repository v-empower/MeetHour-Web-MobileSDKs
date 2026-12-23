import 'dart:convert';

import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';
import 'package:MeetHourSDKTest/widgets/connected_page.dart';

/// Analytics: usage over a date range, per-meeting analytics and feedback.
class AnalyticsPage extends StatefulWidget {
  const AnalyticsPage({super.key});

  @override
  State<AnalyticsPage> createState() => _AnalyticsPageState();
}

class _AnalyticsPageState extends State<AnalyticsPage> with ConnectedLoad {
  DateTimeRange _range = DateTimeRange(
    start: DateTime.now().subtract(const Duration(days: 30)),
    end: DateTime.now(),
  );
  Map<String, dynamic> _usage = const {};
  List<Map<String, dynamic>> _meetings = [];
  List<Map<String, dynamic>> _feedback = [];

  static String _day(DateTime d) =>
      '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  @override
  Future<void> load() async {
    final range = {'from_date': _day(_range.start), 'to_date': _day(_range.end)};
    final usage = await session.run('analytics.usageAnalytics', range, (c) => c.analytics.usageAnalytics(range));
    const listParams = {'limit': 20, 'page': 1};
    final list = await session.run('analytics.listAnalytics', listParams, (c) => c.analytics.listAnalytics(listParams));
    final feedbackParams = {...range, 'limit': 20, 'page': 1};
    final feedback = await session.run(
        'analytics.meetingFeedback', feedbackParams, (c) => c.analytics.meetingFeedback(feedbackParams));
    if (!mounted) return;
    setState(() {
      _usage = objFrom(usage, const ['usage', 'data']);
      _meetings = listFrom(list, const ['meeting_analytics', 'analytics', 'meetings']);
      _feedback = listFrom(feedback, const ['feedback', 'ratings']);
    });
  }

  Future<void> _pickRange() async {
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2020),
      lastDate: DateTime.now(),
      initialDateRange: _range,
    );
    if (picked == null) return;
    setState(() => _range = picked);
    reload();
  }

  /// Opens one meeting's analytics from v1.2 and v1.3 side by side.
  Future<void> _details(Map<String, dynamic> meeting) async {
    final params = {'meeting_id': firstOf(meeting, const ['meeting_id', 'id'])};
    String v12, v13;
    const pretty = JsonEncoder.withIndent('  ');
    try {
      v12 = pretty.convert(
          await session.run('analytics.meetingAnalytics', params, (c) => c.analytics.meetingAnalytics(params)));
    } catch (e) {
      v12 = MeetHourSession.describeError(e);
    }
    try {
      v13 = pretty.convert(
          await session.run('analytics.meetingAnalyticsV13', params, (c) => c.analytics.meetingAnalyticsV13(params)));
    } catch (e) {
      v13 = MeetHourSession.describeError(e);
    }
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(textOf(firstOf(meeting, const ['topic', 'meeting_name']), 'Meeting')),
        content: SizedBox(
          width: 620,
          child: SingleChildScrollView(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('v1.2 meeting_analytics', style: TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 6),
              CodeBlock(v12),
              const SizedBox(height: 12),
              const Text('v1.3 meeting_analytics', style: TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 6),
              CodeBlock(v13),
            ]),
          ),
        ),
        actions: [TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Close'))],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => AppPage(
        icon: Icons.insights_outlined,
        title: 'Analytics',
        subtitle: 'How your meetings are used.',
        sdkMethods: const [
          'analytics.usageAnalytics',
          'analytics.listAnalytics',
          'analytics.meetingAnalytics',
          'analytics.meetingAnalyticsV13',
          'analytics.meetingFeedback',
        ],
        onRefresh: session.isConnected ? reload : null,
        children: [
          if (!session.isConnected)
            const ConnectFirstCard()
          else ...[
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                onPressed: _pickRange,
                icon: const Icon(Icons.date_range, size: 18),
                label: Text('${formatDay(_range.start)} – ${formatDay(_range.end)}'),
              ),
            ),
            const SizedBox(height: 12),
            if (error != null) AppAlert(error!),
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Wrap(spacing: 12, runSpacing: 12, children: [
                StatTile('Meetings', textOf(firstOf(_usage, const ['total_meetings', 'meetings', 'meetings_count']), '0'),
                    icon: Icons.event_note_outlined),
                StatTile('Minutes', textOf(firstOf(_usage, const ['total_minutes', 'minutes', 'meeting_minutes']), '0'),
                    icon: Icons.schedule),
                StatTile('Participants',
                    textOf(firstOf(_usage, const ['total_participants', 'participants', 'participants_count']), '0'),
                    icon: Icons.people_outline),
              ]),
            ),
            AppCard(
              padding: 0,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Padding(padding: EdgeInsets.fromLTRB(16, 16, 16, 4), child: AppCardTitle('Meetings')),
                if (loading && _meetings.isEmpty) const LoadingBlock(),
                if (!loading && _meetings.isEmpty) const EmptyState('No meeting analytics yet.', icon: Icons.insights),
                for (final m in _meetings) ...[
                  ListTile(
                    title: Text(textOf(firstOf(m, const ['topic', 'meeting_name']))),
                    subtitle: Text('${formatWhen(firstOf(m, const ['meeting_date', 'start_time', 'date']))} · '
                        '${textOf(firstOf(m, const ['participants', 'participants_count', 'total_participants']), '0')} '
                        'participants · ${textOf(firstOf(m, const ['duration', 'minutes']), '—')}'),
                    trailing: TextButton(onPressed: () => _details(m), child: const Text('Details')),
                  ),
                  const Divider(height: 1),
                ],
              ]),
            ),
            AppCard(
              padding: 0,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Padding(padding: EdgeInsets.fromLTRB(16, 16, 16, 4), child: AppCardTitle('Feedback')),
                if (!loading && _feedback.isEmpty) const EmptyState('No ratings in this period.', icon: Icons.star_outline),
                for (final f in _feedback) ...[
                  ListTile(
                    leading: StatusBadge('★ ${textOf(f['rating'])}',
                        color: AppColors.warning, background: AppColors.warningSoft),
                    title: Text(textOf(firstOf(f, const ['comment', 'comments']), 'No comment')),
                    subtitle: Text('${textOf(firstOf(f, const ['topic', 'meeting_id']))} · '
                        '${textOf(firstOf(f, const ['name', 'participant', 'email']), '')}'),
                  ),
                  const Divider(height: 1),
                ],
              ]),
            ),
          ],
        ],
      );
}
