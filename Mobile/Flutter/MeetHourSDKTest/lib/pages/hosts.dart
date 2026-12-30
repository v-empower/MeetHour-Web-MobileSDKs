import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';
import 'package:MeetHourSDKTest/widgets/connected_page.dart';

/// What a host may do (the fields of hosts.saveHostPermissions).
const hostPermissions = <String, String>{
  'create_contact': 'Create contacts',
  'get_own_contacts': 'See own contacts',
  'get_all_contacts': 'See all contacts',
  'get_own_recordings': 'See own recordings',
  'get_all_recordings': 'See all recordings',
  'get_own_analytics': 'See own analytics',
  'get_all_analytics': 'See all analytics',
  'get_own_invoice': 'See own invoices',
  'get_all_invoices': 'See all invoices',
  'config_settings': 'Conference settings',
  'theme_settings': 'Theme settings',
  'developer_settings': 'Developer settings',
};

/// Hosts: licensed hosts on the subscription, add one from contacts, their permissions.
class HostsPage extends StatefulWidget {
  const HostsPage({super.key});

  @override
  State<HostsPage> createState() => _HostsPageState();
}

class _HostsPageState extends State<HostsPage> with ConnectedLoad {
  List<Map<String, dynamic>> _hosts = [];
  List<Map<String, dynamic>> _contacts = [];
  final _subscription = TextEditingController();
  dynamic _contactId;

  static dynamic _id(Map<String, dynamic> h) => firstOf(h, const ['host_id', 'id']);

  @override
  Future<void> load() async {
    final hosts = await session.run('hosts.listHosts', const {}, (c) => c.hosts.listHosts());
    const contactParams = {'limit': 100, 'page': 1, 'exclude_hosts': 1};
    final contacts =
        await session.run('contacts.listContacts', contactParams, (c) => c.contacts.listContacts(contactParams));
    String subscriptionId = '';
    try {
      final sub = await session.run('subscriptions.mySubscription', const {}, (c) => c.subscriptions.mySubscription());
      subscriptionId = textOf(firstOf(objFrom(sub, const ['subscription', 'data']), const ['subscription_id', 'id']), '');
    } catch (_) {
      // The subscription ID can still be typed in.
    }
    if (!mounted) return;
    setState(() {
      _hosts = listFrom(hosts, const ['hosts']);
      _contacts = listFrom(contacts, const ['contacts', 'usercontacts']);
      if (_subscription.text.isEmpty) _subscription.text = subscriptionId;
      if (!_contacts.any((c) => c['id'] == _contactId)) _contactId = _contacts.isEmpty ? null : _contacts.first['id'];
    });
  }

  Future<void> _add(String subscriptionId) async {
    if (_contactId == null || subscriptionId.trim().isEmpty) {
      showMessage(context, 'Choose a contact and enter the subscription ID.');
      return;
    }
    final params = {
      'subscription_id': int.tryParse(subscriptionId.trim()) ?? subscriptionId.trim(),
      'usercontact_id': _contactId,
    };
    await act('Host added.', () => session.run('hosts.addHost', params, (c) => c.hosts.addHost(params)));
  }

  Future<void> _remove(Map<String, dynamic> host) async {
    final ok = await confirmAction(context,
        title: 'Remove ${personName(host)} as a host?',
        message: 'Their licence becomes free. Their meetings and recordings stay.',
        confirmLabel: 'Remove');
    if (!ok) return;
    final params = {'host_id': _id(host)};
    await act('Host removed.', () => session.run('hosts.deleteHost', params, (c) => c.hosts.deleteHost(params)));
  }

  Future<void> _permissions(Map<String, dynamic> host) async {
    Map<String, dynamic> current;
    try {
      final params = {'host_id': _id(host)};
      current = objFrom(await session.run('hosts.getHostPermissions', params, (c) => c.hosts.getHostPermissions(params)),
          const ['permissions', 'host_permissions', 'data']);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
      return;
    }
    if (!mounted) return;
    final granted = {for (final k in hostPermissions.keys) k: truthy(current[k])};
    final save = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setLocal) => AlertDialog(
          title: Text('Permissions · ${personName(host)}'),
          content: SizedBox(
            width: 420,
            child: SingleChildScrollView(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                for (final entry in hostPermissions.entries)
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    value: granted[entry.key],
                    title: Text(entry.value),
                    onChanged: (v) => setLocal(() => granted[entry.key] = v ?? false),
                  ),
              ]),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Save permissions')),
          ],
        ),
      ),
    );
    if (save != true) return;
    final params = {'host_id': _id(host), for (final e in granted.entries) e.key: e.value ? 1 : 0};
    await act('Permissions saved.',
        () => session.run('hosts.saveHostPermissions', params, (c) => c.hosts.saveHostPermissions(params)),
        reloadAfter: false);
  }

  @override
  void dispose() {
    _subscription.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppPage(
      icon: Icons.badge_outlined,
      title: 'Hosts',
      subtitle: 'Licensed hosts on your subscription and what they may do.',
      sdkMethods: const [
        'hosts.listHosts',
        'hosts.addHost',
        'hosts.deleteHost',
        'hosts.getHostPermissions',
        'hosts.saveHostPermissions',
        'contacts.listContacts',
        'subscriptions.mySubscription',
      ],
      onRefresh: session.isConnected ? reload : null,
      children: [
        if (!session.isConnected)
          const ConnectFirstCard()
        else ...[
          if (error != null) AppAlert(error!),
          AppCard(
            padding: 0,
            child: Column(children: [
              if (loading && _hosts.isEmpty) const LoadingBlock(),
              if (!loading && _hosts.isEmpty && error == null)
                const EmptyState('No hosts yet. Hosts are contacts with a licence on your subscription.',
                    icon: Icons.badge_outlined),
              for (final h in _hosts) ...[
                ListTile(
                  leading: CircleAvatar(
                    backgroundColor: AppColors.light,
                    child: Text(personName(h).characters.first.toUpperCase(),
                        style: const TextStyle(color: AppColors.deep, fontWeight: FontWeight.w700)),
                  ),
                  title: Text(personName(h)),
                  subtitle: Text(textOf(h['email'], '')),
                  trailing: Wrap(children: [
                    TextButton(onPressed: () => _permissions(h), child: const Text('Permissions')),
                    IconButton(
                      tooltip: 'Remove ${personName(h)}',
                      icon: const Icon(Icons.person_remove_outlined, color: AppColors.danger),
                      onPressed: () => _remove(h),
                    ),
                  ]),
                ),
                const Divider(height: 1),
              ],
            ]),
          ),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const AppCardTitle('Add a host from your contacts'),
              const SizedBox(height: 12),
              DropdownButtonFormField<dynamic>(
                value: _contactId,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Contact'),
                items: [
                  for (final c in _contacts)
                    DropdownMenuItem(
                      value: c['id'],
                      child: Text('${personName(c)}${c['email'] != null ? ' · ${c['email']}' : ''}',
                          overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: (v) => setState(() => _contactId = v),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _subscription,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Subscription ID'),
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: _contacts.isEmpty ? null : () => _add(_subscription.text),
                child: const Text('Add host'),
              ),
            ]),
          ),
        ],
      ],
    );
  }
}
