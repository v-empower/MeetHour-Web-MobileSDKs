import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';
import 'package:MeetHourSDKTest/widgets/connected_page.dart';

/// Transcriptions: quota, list, transcript viewer.
class TranscriptionsPage extends StatefulWidget {
  const TranscriptionsPage({super.key});

  @override
  State<TranscriptionsPage> createState() => _TranscriptionsPageState();
}

class _TranscriptionsPageState extends State<TranscriptionsPage> with ConnectedLoad {
  Map<String, dynamic> _quota = const {};
  List<Map<String, dynamic>> _rows = [];

  @override
  Future<void> load() async {
    final quota =
        await session.run('recordings.getTranscriptionQuota', const {}, (c) => c.recordings.getTranscriptionQuota());
    const params = {'limit': 20, 'page': 1};
    final list =
        await session.run('recordings.listTranscriptions', params, (c) => c.recordings.listTranscriptions(params));
    if (!mounted) return;
    setState(() {
      _quota = objFrom(quota, const ['quota', 'data']);
      _rows = listFrom(list, const ['transcriptions']);
    });
  }

  Future<void> _open(Map<String, dynamic> row) async {
    final params = {'transcription_id': firstOf(row, const ['transcription_id', 'id'])};
    try {
      final r = await session.run(
          'recordings.viewTranscription', params, (c) => c.recordings.viewTranscription(params));
      final t = objFrom(r, const ['transcription', 'data']);
      final lines = listFrom(t, const ['transcript', 'segments', 'lines']);
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(textOf(firstOf(row, const ['topic', 'meeting_name', 'meeting_id']), 'Transcript')),
          content: SizedBox(
            width: 560,
            child: SingleChildScrollView(
              child: lines.isEmpty
                  ? Text(textOf(firstOf(t, const ['transcript', 'text', 'content']), 'No transcript text.'))
                  : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      for (final l in lines)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(
                              '${textOf(firstOf(l, const ['speaker', 'name', 'participant']), '')}  '
                              '${textOf(firstOf(l, const ['time', 'start', 'timestamp']), '')}',
                              style: const TextStyle(color: AppColors.primary, fontWeight: FontWeight.w600, fontSize: 13),
                            ),
                            Text(textOf(firstOf(l, const ['text', 'content']), '')),
                          ]),
                        ),
                    ]),
            ),
          ),
          actions: [TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Close'))],
        ),
      );
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
        icon: Icons.subtitles_outlined,
        title: 'Transcriptions',
        subtitle: 'Meeting transcripts and your transcription quota.',
        sdkMethods: const [
          'recordings.getTranscriptionQuota',
          'recordings.listTranscriptions',
          'recordings.viewTranscription',
        ],
        onRefresh: session.isConnected ? reload : null,
        children: [
          if (!session.isConnected)
            const ConnectFirstCard()
          else ...[
            if (error != null) AppAlert(error!),
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Wrap(spacing: 12, runSpacing: 12, children: [
                StatTile('Used (min)', textOf(firstOf(_quota, const ['used_min', 'used_minutes', 'used']), '0'),
                    icon: Icons.timelapse),
                StatTile('Quota (min)', textOf(firstOf(_quota, const ['max_transcription_min', 'total_minutes', 'total'])),
                    icon: Icons.inventory_2_outlined),
                StatTile('Remaining (min)', textOf(firstOf(_quota, const ['remaining_min', 'remaining_minutes', 'remaining'])),
                    icon: Icons.hourglass_bottom),
              ]),
            ),
            AppCard(
              padding: 0,
              child: Column(children: [
                if (loading && _rows.isEmpty) const LoadingBlock(),
                if (!loading && _rows.isEmpty && error == null)
                  const EmptyState('No transcriptions yet. Turn on transcription in a meeting to get one.',
                      icon: Icons.subtitles_outlined),
                for (final t in _rows) ...[
                  ListTile(
                    leading: const Icon(Icons.description_outlined, color: AppColors.primary),
                    title: Text(textOf(firstOf(t, const ['topic', 'meeting_name', 'meeting_id']))),
                    subtitle: Text(
                        '${formatWhen(firstOf(t, const ['created_at', 'date']))} · ${textOf(t['language'], '')}'),
                    trailing: TextButton(onPressed: () => _open(t), child: const Text('View')),
                    onTap: () => _open(t),
                  ),
                  const Divider(height: 1),
                ],
              ]),
            ),
          ],
        ],
      );
}
