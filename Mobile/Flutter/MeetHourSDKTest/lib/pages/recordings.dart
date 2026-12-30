import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Cloud recordings: list (Meet Hour, Dropbox, OneDrive), play, delete, default storage.
class RecordingsPage extends StatefulWidget {
  const RecordingsPage({super.key});

  @override
  State<RecordingsPage> createState() => _RecordingsPageState();
}

class _RecordingsPageState extends State<RecordingsPage> {
  static const _storages = ['MeetHour', 'Dropbox', 'OneDrive'];
  static const _lists = ['meethour_recordings', 'dropbox_recordings', 'onedrive_recordings', 'custom_recordings', 'recordings'];
  final _session = MeetHourSession.instance;
  List<Map<String, dynamic>> _recordings = [];
  bool _loading = false;
  String? _error;
  String? _storage;
  bool _wasConnected = false;

  @override
  void initState() {
    super.initState();
    _session.addListener(_onSession);
    _onSession();
  }

  @override
  void dispose() {
    _session.removeListener(_onSession);
    super.dispose();
  }

  void _onSession() {
    if (_session.isConnected && !_wasConnected) _load();
    _wasConnected = _session.isConnected;
    if (mounted) setState(() {});
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      const params = {'limit': 50, 'page': 1};
      final response = await _session.run('recordings.listRecordings', params, (c) => c.recordings.listRecordings(params));
      final all = <Map<String, dynamic>>[];
      for (final key in _lists) {
        all.addAll(listFrom(response, [key]));
      }
      all.sort((a, b) => textOf(b['recording_date'], '').compareTo(textOf(a['recording_date'], '')));
      if (mounted) setState(() => _recordings = all);
    } catch (e) {
      if (mounted) setState(() => _error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _play(Map<String, dynamic> recording) async {
    final params = {'recording_id': recording['recording_id']};
    try {
      final response = await _session.run('recordings.getRecording', params, (c) => c.recordings.getRecording(params));
      final details = response['recording'] is Map ? Map<String, dynamic>.from(response['recording']) : recording;
      final link = [details['video_share_url'], details['recording_path'], details['download_url']]
          .map((v) => textOf(v, ''))
          .firstWhere((v) => v.startsWith('http'), orElse: () => '');
      if (link.isEmpty) {
        if (mounted) showMessage(context, 'This recording has no playable link yet.');
        return;
      }
      await launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _delete(Map<String, dynamic> recording) async {
    final ok = await confirmAction(context,
        title: 'Delete recording?',
        message: 'Deletes ${textOf(recording['recording_name'])} from ${textOf(recording['recording_type'])}. '
            'This cannot be undone.',
        confirmLabel: 'Delete');
    if (!ok) return;
    final params = {'recording_id': recording['recording_id']};
    try {
      await _session.run('recordings.deleteRecording', params, (c) => c.recordings.deleteRecording(params));
      if (mounted) showMessage(context, 'Recording deleted.');
      _load();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _saveStorage(String storage) async {
    final params = {'default_recording_storage': storage};
    try {
      await _session.run('storage.saveDefaultStorage', params, (c) => c.storage.saveDefaultStorage(params));
      if (mounted) {
        setState(() => _storage = storage);
        showMessage(context, 'New recordings go to $storage.');
      }
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  static String _size(dynamic bytes) {
    final b = double.tryParse('$bytes');
    if (b == null) return '—';
    if (b > 1024 * 1024 * 1024) return '${(b / (1024 * 1024 * 1024)).toStringAsFixed(1)} GB';
    return '${(b / (1024 * 1024)).toStringAsFixed(1)} MB';
  }

  @override
  Widget build(BuildContext context) => AppPage(
        icon: Icons.video_library_outlined,
        title: 'Recordings',
        subtitle: 'Cloud recordings of your meetings.',
        sdkMethods: const [
          'recordings.listRecordings',
          'recordings.getRecording',
          'recordings.deleteRecording',
          'storage.saveDefaultStorage',
        ],
        onRefresh: _session.isConnected ? _load : null,
        children: [
          if (!_session.isConnected)
            const ConnectFirstCard()
          else ...[
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const AppCardTitle('Default storage'),
                  const SizedBox(height: 4),
                  const Text('Where new recordings are saved.', style: TextStyle(color: AppColors.muted)),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final s in _storages)
                        ChoiceChip(
                          label: Text(s),
                          selected: _storage == s,
                          onSelected: (_) => _saveStorage(s),
                        ),
                    ],
                  ),
                ],
              ),
            ),
            if (_error != null) AppAlert(_error!),
            AppCard(
              padding: 0,
              child: Column(
                children: [
                  if (_loading && _recordings.isEmpty) const LoadingBlock(),
                  if (!_loading && _recordings.isEmpty && _error == null)
                    const EmptyState('No recordings yet.', icon: Icons.video_library_outlined),
                  for (final r in _recordings) ...[
                    ListTile(
                      leading: const Icon(Icons.play_circle_outline, color: AppColors.primary, size: 32),
                      title: Text(textOf(r['topic'], textOf(r['recording_name']))),
                      subtitle: Text(
                        '${textOf(r['recording_date'])} · ${textOf(r['duration']).split('.').first} · '
                        '${_size(r['recording_size'])} · ${textOf(r['recording_type'])}',
                        style: const TextStyle(color: AppColors.muted),
                      ),
                      onTap: () => _play(r),
                      trailing: PopupMenuButton<String>(
                        tooltip: 'Recording actions',
                        onSelected: (v) => v == 'play' ? _play(r) : _delete(r),
                        itemBuilder: (_) => const [
                          PopupMenuItem(value: 'play', child: Text('Play / download')),
                          PopupMenuItem(value: 'delete', child: Text('Delete', style: TextStyle(color: AppColors.danger))),
                        ],
                      ),
                    ),
                    const Divider(height: 1),
                  ],
                ],
              ),
            ),
          ],
        ],
      );
}
