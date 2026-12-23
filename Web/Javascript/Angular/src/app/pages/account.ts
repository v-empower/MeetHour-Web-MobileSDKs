import { Component } from '@angular/core';

import { PageBase, SHARED, settled } from '../ui';
import { bool, first, listFrom, num, objFrom, text } from '../util';

@Component({
  selector: 'app-subscription',
  imports: [SHARED],
  template: `
    <mh-page title="Subscription" subtitle="Your plan, licences and billing." [error]="error()" [notice]="notice()" [methods]="methods">
      @if (!backend.token()) { <section class="mh-card"><mh-not-connected what="your subscription" /></section> }
      @else if (data(); as d) {
        <div class="mh-alert mh-alert-warning" role="note"><strong>These actions change real billing</strong>Each one asks first and says what happens.</div>
        <div class="mh-grid mh-grid-2">
          <section class="mh-card">
            <div class="mh-card-header"><h2>{{ d.plan.name }}</h2><span class="mh-badge">{{ d.plan.status }}</span></div>
            <dl class="mh-kv"><dt>Subscription ID</dt><dd class="mh-mono">{{ d.plan.id }}</dd><dt>Licences</dt><dd>{{ d.plan.licences }}</dd><dt>Renews</dt><dd>{{ d.plan.renews }}</dd><dt>Price</dt><dd>{{ d.plan.price }}</dd></dl>
            <h3 class="mh-mt">Features</h3>
            @if (!d.features.length) { <p class="mh-muted">No feature list returned.</p> } @else { <dl class="mh-kv">@for (f of d.features; track $index) {<dt>{{ f[0] }}</dt><dd>{{ f[1] }}</dd>}</dl> }
            @if (d.refund) { <details class="mh-mt"><summary>Refund preview</summary><pre class="mh-code">{{ json(d.refund) }}</pre></details> }
          </section>
          <section class="mh-card">
            <div class="mh-card-header"><h2>Change</h2></div>
            <form class="mh-row" (submit)="quantity($event)">
              <label for="s-qty">Licences</label><input class="mh-input" id="s-qty" name="qty" type="number" min="1" [value]="d.qty" style="max-width:7rem">
              <button class="mh-btn mh-btn-secondary">Update licences</button>
            </form>
            <form class="mh-row mh-mt" (submit)="pause($event)">
              <label for="s-months">Pause for</label>
              <select class="mh-select" id="s-months" name="months" style="max-width:9rem"><option value="1">1 month</option><option value="2">2 months</option><option value="3">3 months</option></select>
              <button class="mh-btn mh-btn-secondary">Pause</button>
            </form>
            <div class="mh-row mh-mt">
              <button type="button" class="mh-btn mh-btn-secondary" (click)="resume()">Resume</button>
              <button type="button" class="mh-btn mh-btn-secondary" (click)="cancelChange()">Cancel scheduled change</button>
              <button type="button" class="mh-btn mh-btn-danger" (click)="cancel()">Cancel subscription</button>
            </div>
            @if (d.subs.length > 1) {
              <form class="mh-row mh-mt" (submit)="switchTo($event)">
                <label for="s-switch">Switch to</label>
                <select class="mh-select" id="s-switch" name="subscription_id">@for (x of d.subs; track $index) {<option [value]="x.id">{{ x.name }}</option>}</select>
                <button class="mh-btn mh-btn-secondary">Switch</button>
              </form>
            }
          </section>
        </div>
      }
    </mh-page>`
})
export class SubscriptionPage extends PageBase<any> {
  methods = ['subscriptions.mySubscription', 'account.getCurrentSubscriptionFeatures', 'subscriptions.listUserSubscriptions', 'subscriptions.refundPreview', 'subscriptions.updateLicenceQuantity',
    'subscriptions.pauseSubscription', 'subscriptions.resumeSubscription', 'subscriptions.cancelSubscription', 'subscriptions.cancelScheduledChange', 'subscriptions.switchSubscription'];
  private get s() { return this.api.subscriptions; }
  async fetch() {
    if (!this.backend.token()) return null;
    const [sub, feat, list, refund] = await Promise.all([settled(this.backend.call(this.s.mySubscription())), settled(this.backend.call(this.api.account.getCurrentSubscriptionFeatures())),
      settled(this.backend.call(this.s.listUserSubscriptions())), settled(this.backend.call(this.s.refundPreview()))]);
    const err = sub.error || feat.error || list.error;
    if (err) this.error.set(err);
    const p = objFrom(sub.data, ['subscription', 'data']);
    const f: any = feat.data || {};
    const fd = f.features || f.data?.features || f.data || {};
    const licences = text(first(p, ['quantity', 'licence_quantity', 'licenses', 'total_licenses'], null));
    return {
      plan: { name: text(first(p, ['plan_name', 'name', 'plan'], null)), status: text(first(p, ['status', 'subscription_status'], null)), licences, renews: text(first(p, ['next_billing_date', 'renews_at', 'end_date', 'expiry_date'], null)),
        price: text(first(p, ['price', 'amount'], null)), id: text(first(p, ['subscription_id', 'id'], null)) },
      qty: num(licences, 1) || 1,
      features: Array.isArray(fd) ? fd.map((x: any) => [text(x.name || x.feature || x), text(x.value !== undefined ? x.value : 'Included')]) : Object.entries(fd).filter(([, v]) => typeof v !== 'object').map(([k, v]) => [k.replace(/_/g, ' '), text(v)]),
      subs: listFrom(list.data, ['subscriptions', 'user_subscriptions']).map(x => ({ id: first(x, ['subscription_id', 'id'], ''), name: text(first(x, ['plan_name', 'name'], null)) + (x.status ? ` (${x.status})` : '') })),
      refund: refund.data || null
    };
  }
  quantity(e: Event) { const v = this.values(e); this.run(() => this.backend.call(this.s.updateLicenceQuantity({ qty: num(v['qty'], 1) })), 'Licence quantity updated.', { confirm: 'Change the licence quantity? Your next invoice is prorated.' }); }
  pause(e: Event) { const v = this.values(e); this.run(() => this.backend.call(this.s.pauseSubscription({ months: num(v['months'], 1) })), 'Subscription paused.', { confirm: 'Pause billing? Meetings stop working until you resume.' }); }
  resume() { this.run(() => this.backend.call(this.s.resumeSubscription()), 'Subscription resumed.', { confirm: 'Resume the subscription? Billing starts again today.' }); }
  cancelChange() { this.run(() => this.backend.call(this.s.cancelScheduledChange()), 'Scheduled change cancelled.', { confirm: 'Cancel the scheduled plan change? Your current plan continues.' }); }
  cancel() { this.run(() => this.backend.call(this.s.cancelSubscription({ cancel_type: 'end_of_term' })), 'Subscription cancelled.', { confirm: 'Cancel the subscription at the end of the current term? You keep access until then.' }); }
  switchTo(e: Event) { const v = this.values(e); this.run(() => this.backend.call(this.s.switchSubscription({ subscription_id: num(v['subscription_id']) || v['subscription_id'] })), 'Switched subscription.', { confirm: "Switch the active subscription? Pages show the other subscription's data." }); }
}

@Component({
  selector: 'app-notifications',
  imports: [SHARED],
  template: `
    <mh-page title="Notifications" subtitle="What Meet Hour has told you." [error]="error()" [notice]="notice()"
      [methods]="['notifications.notificationCentre', 'notifications.markNotificationsRead', 'notifications.saveNotificationSettings']">
      <div class="mh-grid mh-grid-2">
        <section class="mh-card">
          <div class="mh-card-header"><h2>Inbox @if (unread()) {<span class="mh-badge mh-badge-warning">{{ unread() }} unread</span>}</h2>
            <button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" [disabled]="!backend.token() || !unread()" (click)="markRead([])">Mark all read</button>
          </div>
          @if (!backend.token()) { <mh-not-connected what="notifications" /> }
          @else if (!data()?.length) { <mh-empty heading="Nothing new" text="Meet Hour tells you here about meetings, recordings and billing." /> }
          @else {
            @for (n of data()!; track $index) {
              <div class="mh-card">
                <div class="mh-row mh-between"><strong>{{ n.title }}</strong>@if (n.unread) {<span class="mh-badge mh-badge-warning">Unread</span>}</div>
                @if (n.body) {<p>{{ n.body }}</p>}
                <div class="mh-row mh-between"><span class="mh-muted">{{ n.at }}</span>@if (n.unread) {<button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="markRead([n.id])">Mark read</button>}</div>
              </div>
            }
          }
        </section>
        <section class="mh-card">
          <div class="mh-card-header"><h2>Settings</h2></div>
          <form class="mh-form" (submit)="saveSettings($event)">
            <label class="mh-check"><input type="checkbox" name="email_notification" value="1" checked> Email notifications</label>
            <label class="mh-check"><input type="checkbox" name="push_notification" value="1" checked> Push notifications</label>
            <label class="mh-check"><input type="checkbox" name="sms_notification" value="1"> SMS notifications</label>
            <label class="mh-check"><input type="checkbox" name="participant_notify_email" value="1" checked> Email me when participants join</label>
            <div class="mh-form-actions"><button class="mh-btn" [disabled]="!backend.token()">Save settings</button></div>
          </form>
        </section>
      </div>
    </mh-page>`
})
export class NotificationsPage extends PageBase<{ id: number; title: string; body: string; at: string; unread: boolean }[]> {
  unread = () => (this.data() || []).filter(n => n.unread).length;
  async fetch() {
    if (!this.backend.token()) return [];
    const r = await this.backend.call(this.api.notifications.notificationCentre({ limit: 50, page: 1 }));
    return listFrom(r, ['notifications']).map(n => ({ id: num(n.id), title: text(first(n, ['title', 'subject', 'type'], null)), body: text(first(n, ['message', 'body', 'description'], null), ''),
      at: text(first(n, ['created_at', 'date'], null)), unread: !bool(first(n, ['is_read', 'read'], 0)) }));
  }
  markRead(ids: number[]) { this.run(() => this.backend.call(this.api.notifications.markNotificationsRead({ ids, all: ids.length ? 0 : 1 })), 'Marked as read.'); }
  saveSettings(e: Event) {
    const v = this.values(e);
    this.run(() => this.backend.call(this.api.notifications.saveNotificationSettings({ email_notification: bool(v['email_notification']) ? 1 : 0, sms_notification: bool(v['sms_notification']) ? 1 : 0,
      push_notification: bool(v['push_notification']) ? 1 : 0, participant_notify_email: bool(v['participant_notify_email']) ? 1 : 0 })), 'Notification settings saved.');
  }
}
