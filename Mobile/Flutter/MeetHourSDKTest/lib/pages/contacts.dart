import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Contacts and groups: search, add, edit, delete.
class ContactsPage extends StatefulWidget {
  const ContactsPage({super.key});

  @override
  State<ContactsPage> createState() => _ContactsPageState();
}

class _ContactsPageState extends State<ContactsPage> {
  static const _pageSize = 20;
  final _session = MeetHourSession.instance;
  final _search = TextEditingController();
  int _tab = 0;
  List<Map<String, dynamic>> _contacts = [];
  List<Map<String, dynamic>> _groups = [];
  int _page = 1;
  int _totalPages = 1;
  bool _loading = false;
  String? _error;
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
    _search.dispose();
    super.dispose();
  }

  void _onSession() {
    if (_session.isConnected && !_wasConnected) _reload();
    _wasConnected = _session.isConnected;
    if (mounted) setState(() {});
  }

  Future<void> _reload() => _tab == 0 ? _loadContacts(reset: true) : _loadGroups();

  Future<void> _guard(Future<void> Function() body) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await body();
    } catch (e) {
      if (mounted) setState(() => _error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadContacts({bool reset = false}) => _guard(() async {
        if (reset) _page = 1;
        final term = _search.text.trim();
        if (term.isNotEmpty) {
          final params = {'search_string': term};
          final response =
              await _session.run('contacts.searchContacts', params, (c) => c.contacts.searchContacts(params));
          _contacts = listFrom(response, const ['usercontacts', 'contacts', 'data']);
          _totalPages = 1;
        } else {
          final params = {'limit': _pageSize, 'page': _page, 'exclude_hosts': 0};
          final response = await _session.run('contacts.listContacts', params, (c) => c.contacts.listContacts(params));
          final page = listFrom(response, const ['contacts']);
          _contacts = reset ? page : [..._contacts, ...page];
          _totalPages = intOf(response['total_pages']) ?? 1;
        }
      });

  Future<void> _loadGroups() => _guard(() async {
        final response = await _session.run('contacts.listGroups', const {}, (c) => c.contacts.listGroups());
        _groups = listFrom(response, const ['groups', 'contact_groups']);
      });

  Future<void> _editContact([Map<String, dynamic>? contact]) async {
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _ContactDialog(contact: contact),
    );
    if (result == null) return;
    final isNew = contact == null;
    final method = isNew ? 'contacts.addContact' : 'contacts.editContact';
    final params = {...result, if (!isNew) 'contact_id': contact['id']};
    try {
      await _session.run(method, params, (c) => isNew ? c.contacts.addContact(params) : c.contacts.editContact(params));
      if (mounted) showMessage(context, isNew ? 'Contact added.' : 'Contact saved.');
      _loadContacts(reset: true);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _deleteContact(Map<String, dynamic> contact) async {
    final ok = await confirmAction(context,
        title: 'Delete contact?',
        message: 'Deletes ${textOf(contact['email'])} from your contacts.',
        confirmLabel: 'Delete');
    if (!ok) return;
    final params = {'contact_id': contact['id']};
    try {
      await _session.run('contacts.deleteContact', params, (c) => c.contacts.deleteContact(params));
      if (mounted) showMessage(context, 'Contact deleted.');
      _loadContacts(reset: true);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _addGroup() async {
    final name = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('New group'),
        content: TextField(
          controller: name,
          autofocus: true,
          decoration: const InputDecoration(labelText: 'Group name'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Add')),
        ],
      ),
    );
    if (ok != true || name.text.trim().isEmpty) return;
    final params = {'name': name.text.trim()};
    try {
      await _session.run('contacts.addGroup', params, (c) => c.contacts.addGroup(params));
      _loadGroups();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _openGroup(Map<String, dynamic> group) async {
    final params = {'group_id': group['id']};
    try {
      final response =
          await _session.run('contacts.listGroupContacts', params, (c) => c.contacts.listGroupContacts(params));
      final members = listFrom(response, const ['contacts', 'group_contacts']);
      if (!mounted) return;
      await showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        builder: (_) => ListView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          children: [
            AppCardTitle(textOf(group['name'], 'Group')),
            const SizedBox(height: 8),
            if (members.isEmpty) const EmptyState('No contacts in this group.'),
            for (final m in members)
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(_name(m)),
                subtitle: Text(textOf(m['email'])),
              ),
          ],
        ),
      );
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  static String _name(Map<String, dynamic> c) {
    final name = '${textOf(c['first_name'] ?? c['firstname'], '')} ${textOf(c['last_name'] ?? c['lastname'], '')}'.trim();
    return name.isEmpty ? textOf(c['email']) : name;
  }

  @override
  Widget build(BuildContext context) => AppPage(
        icon: Icons.people_outline,
        title: 'Contacts',
        subtitle: 'People you can invite to meetings.',
        sdkMethods: const [
          'contacts.listContacts',
          'contacts.searchContacts',
          'contacts.addContact',
          'contacts.editContact',
          'contacts.deleteContact',
          'contacts.listGroups',
          'contacts.addGroup',
          'contacts.listGroupContacts',
        ],
        onRefresh: _session.isConnected ? _reload : null,
        actions: [
          if (_session.isConnected)
            IconButton(
              tooltip: _tab == 0 ? 'Add contact' : 'Add group',
              onPressed: _tab == 0 ? () => _editContact() : _addGroup,
              icon: const Icon(Icons.person_add_alt, color: AppColors.primary),
            ),
        ],
        children: [
          if (!_session.isConnected)
            const ConnectFirstCard()
          else ...[
            AppTabs(
              labels: const ['Contacts', 'Groups'],
              selected: _tab,
              onChanged: (i) {
                setState(() => _tab = i);
                _reload();
              },
            ),
            if (_tab == 0)
              Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: TextField(
                  controller: _search,
                  textInputAction: TextInputAction.search,
                  onSubmitted: (_) => _loadContacts(reset: true),
                  decoration: InputDecoration(
                    labelText: 'Search contacts',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: IconButton(
                      tooltip: 'Clear search',
                      icon: const Icon(Icons.clear),
                      onPressed: () {
                        _search.clear();
                        _loadContacts(reset: true);
                      },
                    ),
                  ),
                ),
              ),
            if (_error != null) AppAlert(_error!),
            AppCard(
              padding: 0,
              child: Column(
                children: [
                  if (_loading && (_tab == 0 ? _contacts : _groups).isEmpty) const LoadingBlock(),
                  if (_tab == 0) ...[
                    if (!_loading && _contacts.isEmpty) const EmptyState('No contacts yet.'),
                    for (final c in _contacts) ...[
                      ListTile(
                        leading: CircleAvatar(
                          backgroundColor: AppColors.primarySoft,
                          child: Text(_name(c).characters.first.toUpperCase(),
                              style: const TextStyle(color: AppColors.primary)),
                        ),
                        title: Text(_name(c)),
                        subtitle: Text(textOf(c['email'])),
                        trailing: PopupMenuButton<String>(
                          tooltip: 'Contact actions',
                          onSelected: (v) => v == 'edit' ? _editContact(c) : _deleteContact(c),
                          itemBuilder: (_) => const [
                            PopupMenuItem(value: 'edit', child: Text('Edit')),
                            PopupMenuItem(value: 'delete', child: Text('Delete', style: TextStyle(color: AppColors.danger))),
                          ],
                        ),
                      ),
                      const Divider(height: 1),
                    ],
                    if (_page < _totalPages)
                      Padding(
                        padding: const EdgeInsets.all(12),
                        child: OutlinedButton(
                          onPressed: _loading
                              ? null
                              : () {
                                  _page++;
                                  _loadContacts();
                                },
                          child: const Text('Load more'),
                        ),
                      ),
                  ] else ...[
                    if (!_loading && _groups.isEmpty) const EmptyState('No groups yet.'),
                    for (final g in _groups) ...[
                      ListTile(
                        leading: const Icon(Icons.group_outlined, color: AppColors.primary),
                        title: Text(textOf(g['name'], 'Group')),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => _openGroup(g),
                      ),
                      const Divider(height: 1),
                    ],
                  ],
                ],
              ),
            ),
          ],
        ],
      );
}

class _ContactDialog extends StatefulWidget {
  const _ContactDialog({this.contact});

  final Map<String, dynamic>? contact;

  @override
  State<_ContactDialog> createState() => _ContactDialogState();
}

class _ContactDialogState extends State<_ContactDialog> {
  final _formKey = GlobalKey<FormState>();
  late final _first = TextEditingController(text: textOf(widget.contact?['first_name'], ''));
  late final _last = TextEditingController(text: textOf(widget.contact?['last_name'], ''));
  late final _email = TextEditingController(text: textOf(widget.contact?['email'], ''));
  late final _phone = TextEditingController(text: textOf(widget.contact?['phone'], ''));

  @override
  void dispose() {
    for (final c in [_first, _last, _email, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: Text(widget.contact == null ? 'Add contact' : 'Edit contact'),
        content: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: _first,
                  decoration: const InputDecoration(labelText: 'First name'),
                  validator: (v) => (v ?? '').trim().isEmpty ? 'Enter a first name' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(controller: _last, decoration: const InputDecoration(labelText: 'Last name')),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'Email'),
                  validator: (v) => (v ?? '').contains('@') ? null : 'Enter an email address',
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Phone (optional)'),
                ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
          TextButton(
            onPressed: () {
              if (_formKey.currentState?.validate() != true) return;
              Navigator.of(context).pop(<String, dynamic>{
                'firstname': _first.text.trim(),
                'lastname': _last.text.trim(),
                'email': _email.text.trim(),
                if (_phone.text.trim().isNotEmpty) 'phone': _phone.text.trim(),
              });
            },
            child: const Text('Save'),
          ),
        ],
      );
}
