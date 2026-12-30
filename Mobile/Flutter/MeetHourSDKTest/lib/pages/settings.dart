import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/config/app_config.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key});

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  final _session = MeetHourSession.instance;
  late final TextEditingController _backend = TextEditingController(text: _session.backendUrl);
  final _formKey = GlobalKey<FormState>();

  @override
  void initState() {
    super.initState();
    _session.addListener(_onSession);
  }

  @override
  void dispose() {
    _session.removeListener(_onSession);
    _backend.dispose();
    super.dispose();
  }

  void _onSession() {
    if (_backend.text.isEmpty && _session.backendUrl.isNotEmpty) _backend.text = _session.backendUrl;
    if (mounted) setState(() {});
  }

  Future<void> _saveAndConnect() async {
    if (_formKey.currentState?.validate() != true) return;
    await _session.saveBackendUrl(_backend.text);
    final ok = await _session.connect();
    if (mounted) showMessage(context, ok ? 'Connected.' : (_session.connectError ?? 'Could not connect.'));
  }

  @override
  Widget build(BuildContext context) => AppPage(
        icon: Icons.settings_outlined,
        title: 'Settings',
        subtitle: 'Where this app gets its Meet Hour access token. Your credentials stay on your backend.',
        sdkMethods: const ['account.getUserDetails'],
        children: [
          AppCard(
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const AppCardTitle('Token backend'),
                  const SizedBox(height: 6),
                  const Text(
                    'The app calls POST <backend>/token for an access token. The backend keeps the client ID, '
                    'client secret, email and password, for example the Node.js example (.env) at http://<your computer>:3000/api. '
                    'On the Android emulator, your computer is 10.0.2.2.',
                    style: TextStyle(color: AppColors.muted, height: 1.4),
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _backend,
                    keyboardType: TextInputType.url,
                    autocorrect: false,
                    decoration: const InputDecoration(
                      labelText: 'Token backend URL',
                      hintText: 'http://10.0.2.2:3000/api',
                    ),
                    validator: (value) {
                      final uri = Uri.tryParse(value?.trim() ?? '');
                      if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
                        return 'Enter a URL like https://example.com/api';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 16),
                  if (_session.connectError != null) AppAlert(_session.connectError!),
                  ElevatedButton(
                    onPressed: _session.connecting ? null : _saveAndConnect,
                    child: Text(_session.connecting ? 'Connecting…' : 'Save & connect'),
                  ),
                  if (_session.isConnected)
                    TextButton(
                      onPressed: () {
                        _session.disconnect();
                        showMessage(context, 'Disconnected. The access token was dropped from memory.');
                      },
                      child: const Text('Disconnect'),
                    ),
                ],
              ),
            ),
          ),
          const AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AppCardTitle('Build settings'),
                SizedBox(height: 8),
                KeyValueList([
                  ('API base URL', AppConfig.apiBaseUrl),
                  ('Conference server', AppConfig.conferenceServerUrl),
                ]),
              ],
            ),
          ),
        ],
      );
}
