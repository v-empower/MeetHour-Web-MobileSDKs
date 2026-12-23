import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';
import 'package:MeetHourSDKTest/widgets/connected_page.dart';

/// Subscription: plan, features, licences and billing actions. Every action is real billing, so each one asks first
/// and says what happens.
class SubscriptionPage extends StatefulWidget {
  const SubscriptionPage({super.key});

  @override
  State<SubscriptionPage> createState() => _SubscriptionPageState();
}

class _SubscriptionPageState extends State<SubscriptionPage> with ConnectedLoad {
  Map<String, dynamic> _plan = const {};
  Map<String, dynamic> _features = const {};
  List<Map<String, dynamic>> _subscriptions = [];
  final _qty = TextEditingController(text: '1');
  int _months = 1;
  dynamic _switchTo;

  @override
  void dispose() {
    _qty.dispose();
    super.dispose();
  }

  @override
  Future<void> load() async {
    final sub = await session.run('subscriptions.mySubscription', const {}, (c) => c.subscriptions.mySubscription());
    Map<String, dynamic> features = const {};
    try {
      final f = await session.run('account.getCurrentSubscriptionFeatures', const {},
          (c) => c.account.getCurrentSubscriptionFeatures());
      features = objFrom(f, const ['features', 'data']);
    } catch (_) {
      // Shown without features.
    }
    List<Map<String, dynamic>> subs = const [];
    try {
      subs = listFrom(
          await session.run('subscriptions.listUserSubscriptions', const {},
              (c) => c.subscriptions.listUserSubscriptions()),
          const ['subscriptions', 'user_subscriptions']);
    } catch (_) {
      // Only one subscription.
    }
    if (!mounted) return;
    setState(() {
      _plan = objFrom(sub, const ['subscription', 'data']);
      _features = features;
      _subscriptions = subs;
      final qty = firstOf(_plan, const ['quantity', 'licence_quantity', 'licenses', 'total_licenses']);
      if (qty != null) _qty.text = '$qty';
      _switchTo ??= subs.isEmpty ? null : firstOf(subs.first, const ['subscription_id', 'id']);
    });
  }

  Future<void> _confirmThen(String title, String message, String done, String method,
      Future<Map<String, dynamic>> Function() call, Map<String, dynamic> params) async {
    final ok = await confirmAction(context, title: title, message: message, confirmLabel: 'Yes, go ahead');
    if (!ok) return;
    await act(done, () => session.run(method, params, (_) => call()));
  }

  Future<void> _refundPreview() async {
    try {
      final r = await session.run('subscriptions.refundPreview', const {}, (c) => c.subscriptions.refundPreview());
      if (!mounted) return;
      final data = objFrom(r, const ['refund', 'data']);
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Refund preview'),
          content: KeyValueList([
            for (final e in data.entries.where((e) => e.value is! Map && e.value is! List)) (e.key, textOf(e.value)),
          ]),
          actions: [TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Close'))],
        ),
      );
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = textOf(firstOf(_plan, const ['status', 'subscription_status']), '');
    final featureRows = _features.entries.where((e) => e.value is! Map && e.value is! List).toList();
    return AppPage(
      icon: Icons.workspace_premium_outlined,
      title: 'Subscription',
      subtitle: 'Your plan, licences and billing.',
      sdkMethods: const [
        'subscriptions.mySubscription',
        'account.getCurrentSubscriptionFeatures',
        'subscriptions.listUserSubscriptions',
        'subscriptions.refundPreview',
        'subscriptions.updateLicenceQuantity',
        'subscriptions.pauseSubscription',
        'subscriptions.resumeSubscription',
        'subscriptions.cancelSubscription',
        'subscriptions.cancelScheduledChange',
        'subscriptions.switchSubscription',
      ],
      onRefresh: session.isConnected ? reload : null,
      children: [
        if (!session.isConnected)
          const ConnectFirstCard()
        else ...[
          if (error != null) AppAlert(error!),
          if (loading && _plan.isEmpty) const LoadingBlock(),
          Container(
            margin: const EdgeInsets.only(bottom: 16),
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(color: AppColors.primary, borderRadius: BorderRadius.circular(16)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('YOUR PLAN',
                  style: TextStyle(color: Colors.white70, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1)),
              const SizedBox(height: 6),
              Text(textOf(firstOf(_plan, const ['plan_name', 'name', 'plan'])),
                  style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text(
                [
                  if (status.isNotEmpty) status,
                  'Renews ${textOf(firstOf(_plan, const ['next_billing_date', 'renews_at', 'end_date', 'expiry_date']))}',
                ].join(' · '),
                style: const TextStyle(color: Colors.white),
              ),
            ]),
          ),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const AppCardTitle('Details'),
              const SizedBox(height: 8),
              KeyValueList([
                ('Subscription ID', textOf(firstOf(_plan, const ['subscription_id', 'id']))),
                ('Licences', textOf(firstOf(_plan, const ['quantity', 'licence_quantity', 'licenses', 'total_licenses']))),
                ('Price', textOf(firstOf(_plan, const ['price', 'amount']))),
              ]),
              if (featureRows.isNotEmpty) ...[
                const Divider(height: 24),
                const Text('Features', style: TextStyle(fontWeight: FontWeight.w600)),
                const SizedBox(height: 8),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  for (final f in featureRows)
                    truthy(f.value)
                        ? StatusBadge(f.key.replaceAll('_', ' '), color: AppColors.success, background: AppColors.successSoft)
                        : StatusBadge('${f.key.replaceAll('_', ' ')}: ${textOf(f.value)}',
                            color: AppColors.muted, background: AppColors.divider),
                ]),
              ],
            ]),
          ),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const AppCardTitle('Licences'),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(
                  child: TextField(
                    controller: _qty,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Licence quantity'),
                  ),
                ),
                const SizedBox(width: 12),
                ElevatedButton(
                  // The theme's buttons are full width; this one sits next to the field.
                  style: ElevatedButton.styleFrom(minimumSize: const Size(110, 48)),
                  onPressed: () {
                    final params = {'qty': int.tryParse(_qty.text.trim()) ?? 1};
                    _confirmThen('Change the licence quantity?', 'Your next invoice is prorated.',
                        'Licence quantity updated.', 'subscriptions.updateLicenceQuantity',
                        () => session.client.subscriptions.updateLicenceQuantity(params), params);
                  },
                  child: const Text('Update'),
                ),
              ]),
            ]),
          ),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const AppCardTitle('Billing'),
              const SizedBox(height: 4),
              const Text('These change your real subscription. Each one asks first.',
                  style: TextStyle(color: AppColors.muted)),
              const SizedBox(height: 12),
              Row(children: [
                DropdownButton<int>(
                  value: _months,
                  items: const [1, 2, 3]
                      .map((m) => DropdownMenuItem(value: m, child: Text('$m month${m == 1 ? '' : 's'}')))
                      .toList(),
                  onChanged: (m) => setState(() => _months = m ?? 1),
                ),
                const SizedBox(width: 12),
                OutlinedButton(
                  onPressed: () {
                    final params = {'months': _months};
                    _confirmThen('Pause billing?', 'Meetings stop working until you resume.', 'Subscription paused.',
                        'subscriptions.pauseSubscription',
                        () => session.client.subscriptions.pauseSubscription(params), params);
                  },
                  child: const Text('Pause'),
                ),
              ]),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                OutlinedButton(
                  onPressed: () => _confirmThen('Resume the subscription?', 'Billing starts again today.',
                      'Subscription resumed.', 'subscriptions.resumeSubscription',
                      () => session.client.subscriptions.resumeSubscription(), const {}),
                  child: const Text('Resume'),
                ),
                OutlinedButton(
                  onPressed: () => _confirmThen('Cancel the scheduled plan change?', 'Your current plan continues.',
                      'Scheduled change cancelled.', 'subscriptions.cancelScheduledChange',
                      () => session.client.subscriptions.cancelScheduledChange(), const {}),
                  child: const Text('Cancel scheduled change'),
                ),
                OutlinedButton(onPressed: _refundPreview, child: const Text('Refund preview')),
                OutlinedButton(
                  style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
                  onPressed: () {
                    const params = {'cancel_type': 'end_of_term'};
                    _confirmThen('Cancel the subscription?',
                        'It ends at the end of the current term. You keep access until then.',
                        'Subscription cancelled.', 'subscriptions.cancelSubscription',
                        () => session.client.subscriptions.cancelSubscription(params), params);
                  },
                  child: const Text('Cancel subscription'),
                ),
              ]),
              if (_subscriptions.length > 1) ...[
                const Divider(height: 24),
                Row(children: [
                  Expanded(
                    child: DropdownButtonFormField<dynamic>(
                      value: _switchTo,
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Switch to'),
                      items: [
                        for (final s in _subscriptions)
                          DropdownMenuItem(
                            value: firstOf(s, const ['subscription_id', 'id']),
                            child: Text('${textOf(firstOf(s, const ['plan_name', 'name']))}'
                                '${s['status'] != null ? ' (${s['status']})' : ''}'),
                          ),
                      ],
                      onChanged: (v) => setState(() => _switchTo = v),
                    ),
                  ),
                  const SizedBox(width: 12),
                  OutlinedButton(
                    onPressed: _switchTo == null
                        ? null
                        : () {
                            final params = {'subscription_id': _switchTo};
                            _confirmThen('Switch the active subscription?',
                                "Pages then show the other subscription's data.", 'Switched subscription.',
                                'subscriptions.switchSubscription',
                                () => session.client.subscriptions.switchSubscription(params), params);
                          },
                    child: const Text('Switch'),
                  ),
                ]),
              ],
            ]),
          ),
        ],
      ],
    );
  }
}
