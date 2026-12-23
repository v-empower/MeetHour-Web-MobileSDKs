import { Component, ElementRef, effect, viewChild } from '@angular/core';

import { PageBase, SHARED, settled } from '../ui';
import { HOST_PERMISSIONS, arr, bool, contactName, first, listFrom, num, objFrom, text } from '../util';

const ids = (v: unknown) => arr(v).map(Number).filter(Boolean);

function parseCsv(csv: string) {
  const lines = String(csv || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].split(',').map(h => h.trim().toLowerCase());
  const hasHeader = head.includes('email');
  const cols = (hasHeader ? head : ['first_name', 'last_name', 'email']).map(h => ({ firstname: 'first_name', lastname: 'last_name' })[h] || h);
  return (hasHeader ? lines.slice(1) : lines).map(line => {
    const cells = line.split(',');
    return Object.fromEntries(cols.map((k, i) => [k, (cells[i] || '').trim()]));
  });
}

interface Person { id: any; name: string; email: string; phone: string; firstname: string; lastname: string }
const person = (c: any): Person => ({ id: c.id ?? c.contact_id, name: contactName(c), email: text(c.email, ''), phone: text(c.phone, ''),
  firstname: first(c, ['firstname', 'first_name'], ''), lastname: first(c, ['lastname', 'last_name'], '') });

@Component({
  selector: 'app-contacts',
  imports: [SHARED],
  template: `
    <mh-page title="Contacts" subtitle="People you can invite to meetings." [error]="error()" [notice]="notice()"
      [methods]="['contacts.listContacts', 'contacts.searchContacts', 'contacts.addContact', 'contacts.editContact', 'contacts.deleteContact', 'contacts.listGroups', 'contacts.addGroup', 'contacts.editGroup', 'contacts.deleteGroup', 'contacts.listGroupContacts', 'contacts.addContactsToGroup', 'contacts.removeContactsFromGroup', 'contacts.importGroupContacts']">
      <section class="mh-card">
        <div class="mh-tabs" role="tablist">
          <a role="tab" href="#/contacts" [attr.aria-selected]="tab === 'contacts'">Contacts</a>
          <a role="tab" href="#/contacts?tab=groups" [attr.aria-selected]="tab === 'groups'">Groups</a>
        </div>
        @if (tab === 'contacts') {
          <div class="mh-row mh-between mh-mb">
            <form class="mh-row" role="search" (submit)="search($event)">
              <label class="mh-sr-only" for="c-q">Search contacts</label>
              <input class="mh-input" id="c-q" name="q" type="search" placeholder="Search by name or email" [value]="params['q'] || ''">
              <button class="mh-btn mh-btn-secondary">Search</button>
            </form>
            <button type="button" class="mh-btn" [disabled]="!backend.token()" (click)="dialog().nativeElement.showModal()">Add contact</button>
          </div>
          @if (!backend.token()) { <mh-not-connected what="your contacts" /> }
          @else if (!data()?.contacts?.length) { <mh-empty [heading]="params['q'] ? 'No contact matches “' + params['q'] + '”' : 'No contacts yet'" text="Add people you invite often." /> }
          @else {
            <form (submit)="addToGroup($event)">
              <div class="mh-table-wrap"><table class="mh-table">
                <thead><tr><th><span class="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Phone</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
                <tbody>
                  @for (c of data()!.contacts; track c.id) {
                    <tr><td><input type="checkbox" name="contact_ids" [value]="c.id" [attr.aria-label]="'Select ' + c.name"></td><td>{{ c.name }}</td><td>{{ c.email }}</td><td>{{ c.phone || '—' }}</td>
                      <td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/contacts?edit=' + c.id">Edit</a>
                        <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="deleteContact(c)">Delete</button></td></tr>
                  }
                </tbody>
              </table></div>
              <div class="mh-row mh-mt">
                <label for="bulk-group">Add selected to group</label>
                <select class="mh-select" id="bulk-group" name="group_id" required>@for (g of data()!.groups; track g.id) {<option [value]="g.id">{{ g.name }}</option>}</select>
                <button class="mh-btn mh-btn-secondary" [disabled]="!data()!.groups.length">Add to group</button>
              </div>
            </form>
            @if (!params['q']) { <mh-pager base="#/contacts" [page]="page" [total]="data()!.total" /> }
          }
          <dialog class="mh-modal" #contactDialog (cancel)="closeDialog()">
            <form (submit)="saveContact($event)">
              <div class="mh-modal-body mh-form">
                <h2>{{ editing() ? 'Edit contact' : 'Add contact' }}</h2>
                <div class="mh-form-row">
                  <div class="mh-field"><label for="m-first">First name</label><input class="mh-input" id="m-first" name="firstname" required [value]="editing()?.firstname || ''"></div>
                  <div class="mh-field"><label for="m-last">Last name</label><input class="mh-input" id="m-last" name="lastname" [value]="editing()?.lastname || ''"></div>
                </div>
                <div class="mh-field"><label for="m-email">Email</label><input class="mh-input" id="m-email" name="email" type="email" required [value]="editing()?.email || ''"></div>
                <div class="mh-field"><label for="m-phone">Phone</label><input class="mh-input" id="m-phone" name="phone" [value]="editing()?.phone || ''"></div>
              </div>
              <div class="mh-modal-footer"><button type="button" class="mh-btn mh-btn-secondary" (click)="closeDialog()">Cancel</button><button type="submit" class="mh-btn">Save</button></div>
            </form>
          </dialog>
        } @else {
          <div class="mh-grid mh-grid-2">
            <div>
              @if (!backend.token()) { <mh-not-connected what="your groups" /> }
              @else if (!data()?.groups?.length) { <mh-empty heading="No groups yet" text="Groups let you invite several people at once." /> }
              @else {
                <div class="mh-table-wrap"><table class="mh-table">
                  <thead><tr><th>Group</th><th>Contacts</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
                  <tbody>@for (g of data()!.groups; track g.id) {
                    <tr><td><strong>{{ g.name }}</strong>@if (g.description) {<br><span class="mh-muted">{{ g.description }}</span>}</td><td>{{ g.count }}</td>
                      <td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/contacts?tab=groups&group_id=' + g.id">Open</a>
                        <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="deleteGroup(g)">Delete</button></td></tr>
                  }</tbody>
                </table></div>
              }
              <form class="mh-form mh-card mh-mt" (submit)="addGroup($event)">
                <h3>Add group</h3>
                <div class="mh-field"><label for="g-name">Name</label><input class="mh-input" id="g-name" name="name" required></div>
                <div class="mh-field"><label for="g-desc">Description</label><input class="mh-input" id="g-desc" name="description"></div>
                <div class="mh-form-actions"><button class="mh-btn" [disabled]="!backend.token()">Add group</button></div>
              </form>
            </div>
            <div>
              @if (data()?.group; as g) {
                <div class="mh-card">
                  <div class="mh-card-header"><h3>{{ g.name }}</h3></div>
                  <form class="mh-form" (submit)="editGroup($event, g)">
                    <div class="mh-form-row">
                      <div class="mh-field"><label for="eg-name">Name</label><input class="mh-input" id="eg-name" name="name" required [value]="g.name"></div>
                      <div class="mh-field"><label for="eg-desc">Description</label><input class="mh-input" id="eg-desc" name="description" [value]="g.description"></div>
                    </div>
                    <div class="mh-form-actions"><button class="mh-btn mh-btn-secondary mh-btn-sm">Rename</button></div>
                  </form>
                  <form class="mh-mt" (submit)="removeFromGroup($event, g)">
                    @if (!data()!.members.length) { <p class="mh-muted">No contacts in this group.</p> } @else {
                      <div class="mh-checks">@for (m of data()!.members; track m.id) {<label class="mh-check"><input type="checkbox" name="contact_ids" [value]="m.id"> {{ m.name }} <span class="mh-muted">{{ m.email }}</span></label>}</div>
                      <div class="mh-form-actions"><button class="mh-btn mh-btn-sm mh-btn-ghost">Remove selected</button></div>
                    }
                  </form>
                  <form class="mh-form mh-mt" (submit)="importCsv($event, g)">
                    <div class="mh-field"><label for="csv">Import CSV into this group</label>
                      <textarea class="mh-textarea mh-mono" id="csv" name="csv" rows="4" #csv placeholder="first_name,last_name,email"></textarea>
                      <span class="mh-hint">Paste rows, or pick a file: <input type="file" accept=".csv,text/csv" aria-label="CSV file" (change)="readCsv($event, csv)"></span>
                    </div>
                    <div class="mh-form-actions"><button class="mh-btn mh-btn-sm">Import</button></div>
                  </form>
                </div>
              } @else { <mh-empty heading="Open a group" text="See its contacts, rename it, remove contacts or import a CSV." /> }
            </div>
          </div>
        }
      </section>
    </mh-page>`
})
export class ContactsPage extends PageBase<any> {
  dialog = viewChild.required<ElementRef<HTMLDialogElement>>('contactDialog');
  get tab() { return this.params['tab'] === 'groups' ? 'groups' : 'contacts'; }
  get page() { return Math.max(1, num(this.params['page'], 1)); }
  editing = () => (this.params['edit'] && this.data() ? (this.data().contacts as Person[]).find(c => String(c.id) === this.params['edit']) || null : null);

  constructor() {
    super();
    effect(() => {
      const d = this.data();
      if (d && this.params['edit'] && this.editing() && this.tab === 'contacts') queueMicrotask(() => { const el = this.dialog().nativeElement; if (!el.open) el.showModal(); });
    });
  }

  async fetch() {
    if (!this.backend.token()) return null;
    const p = this.params;
    const [list, groups, members] = await Promise.all([
      settled(this.backend.call(p['q'] ? this.api.contacts.searchContacts({ search_string: p['q'] }) : this.api.contacts.listContacts({ limit: 20, page: this.page, exclude_hosts: 0 }))),
      settled(this.backend.call(this.api.contacts.listGroups())),
      p['group_id'] ? settled(this.backend.call(this.api.contacts.listGroupContacts({ group_id: num(p['group_id']) || p['group_id'], limit: 100, page: 1 }))) : Promise.resolve({ data: undefined, error: undefined })
    ]);
    const err = list.error || groups.error || members.error;
    if (err) this.error.set(err);
    const g = listFrom(groups.data, ['groups', 'contact_groups']).map(x => ({ id: x.id, name: text(x.name), description: text(x.description, ''), count: text(first(x, ['contacts_count', 'total_contacts'], null)) }));
    return {
      contacts: listFrom(list.data, ['usercontacts', 'contacts', 'data']).map(person),
      total: Math.max(1, num(first(list.data || {}, ['total_pages'], 1), 1)),
      groups: g,
      members: listFrom(members.data, ['contacts', 'group_contacts']).map(person),
      group: p['group_id'] ? g.find(x => String(x.id) === p['group_id']) || { id: p['group_id'], name: `Group ${p['group_id']}`, description: '', count: '' } : null
    };
  }
  closeDialog() { this.dialog().nativeElement.close(); if (this.params['edit']) this.go('#/contacts'); }
  search(e: Event) { const q = this.values(e)['q']; this.go(q ? `#/contacts?q=${encodeURIComponent(q)}` : '#/contacts'); }
  async saveContact(e: Event) {
    const v = this.values(e);
    const ed = this.editing();
    const ok = await this.run(() => this.backend.call(ed
      ? this.api.contacts.editContact({ contact_id: num(ed.id), firstname: v['firstname'], lastname: v['lastname'], email: v['email'], phone: v['phone'] })
      : this.api.contacts.addContact({ firstname: v['firstname'], lastname: v['lastname'], email: v['email'], phone: v['phone'], is_show_portal: 1 })), ed ? 'Contact saved.' : 'Contact added.');
    if (ok) this.closeDialog();
  }
  deleteContact(c: Person) { this.run(() => this.backend.call(this.api.contacts.deleteContact({ contact_id: num(c.id) })), 'Contact deleted.', { confirm: `Delete ${c.name}?` }); }
  addToGroup(e: Event) {
    const v = this.values(e);
    this.run(async () => {
      if (!ids(v['contact_ids']).length) throw new Error('Select at least one contact.');
      await this.backend.call(this.api.contacts.addContactsToGroup({ group_id: num(v['group_id']) || v['group_id'], contact_id: ids(v['contact_ids']) }));
    }, 'Contacts added to the group.');
  }
  addGroup(e: Event) { const v = this.values(e); this.run(() => this.backend.call(this.api.contacts.addGroup({ name: v['name'], description: v['description'] })), 'Group added.'); }
  editGroup(e: Event, g: any) { const v = this.values(e); this.run(() => this.backend.call(this.api.contacts.editGroup({ group_id: num(g.id) || g.id, name: v['name'], description: v['description'] })), 'Group saved.'); }
  deleteGroup(g: any) { this.run(() => this.backend.call(this.api.contacts.deleteGroup({ group_id: num(g.id) || g.id })), 'Group deleted.', { confirm: `Delete the group ${g.name}? Its contacts stay.` }); }
  removeFromGroup(e: Event, g: any) {
    const v = this.values(e);
    this.run(async () => {
      if (!ids(v['contact_ids']).length) throw new Error('Select at least one contact.');
      await this.backend.call(this.api.contacts.removeContactsFromGroup({ group_id: num(g.id) || g.id, contact_id: ids(v['contact_ids']) }));
    }, 'Contacts removed from the group.');
  }
  importCsv(e: Event, g: any) { const v = this.values(e); this.run(() => this.backend.call(this.api.contacts.importGroupContacts({ group_id: num(g.id) || g.id, contacts: parseCsv(v['csv']) })), 'Contacts imported.'); }
  readCsv(e: Event, target: HTMLTextAreaElement) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) f.text().then(t => { target.value = t; }); }
}

@Component({
  selector: 'app-hosts',
  imports: [SHARED],
  template: `
    <mh-page title="Hosts" subtitle="Licensed hosts on your subscription and what they may do." [error]="error()" [notice]="notice()"
      [methods]="['hosts.listHosts', 'hosts.addHost', 'hosts.editHost', 'hosts.deleteHost', 'hosts.listHostPermissions', 'hosts.getHostPermissions', 'hosts.saveHostPermissions', 'contacts.listContacts', 'subscriptions.mySubscription']">
      <div class="mh-grid mh-grid-2">
        <section class="mh-card">
          <div class="mh-card-header"><h2>Hosts</h2></div>
          @if (!backend.token()) { <mh-not-connected what="your hosts" /> }
          @else if (!data()?.hosts?.length) { <mh-empty heading="No hosts yet" text="Hosts are contacts with a licence on your subscription." /> }
          @else {
            <div class="mh-table-wrap"><table class="mh-table">
              <thead><tr><th>Host</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
              <tbody>@for (h of data()!.hosts; track h.id) {
                <tr><td><strong>{{ h.name }}</strong><br><span class="mh-muted">{{ h.email }}</span></td>
                  <td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="'#/hosts?host_id=' + h.id">Permissions</a>
                    <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" (click)="removeHost(h)">Remove</button></td></tr>
              }</tbody>
            </table></div>
          }
          <form class="mh-form mh-mt" (submit)="addHost($event)">
            <h3>Add host from contacts</h3>
            <div class="mh-form-row">
              <div class="mh-field"><label for="h-contact">Contact</label><select class="mh-select" id="h-contact" name="usercontact_id" required>@for (c of data()?.contacts || []; track c.id) {<option [value]="c.id">{{ c.label }}</option>}</select></div>
              <div class="mh-field"><label for="h-sub">Subscription ID</label><input class="mh-input" id="h-sub" name="subscription_id" required [value]="data()?.subscriptionId || ''"></div>
            </div>
            <div class="mh-form-actions"><button class="mh-btn" [disabled]="!backend.token() || !data()?.contacts?.length">Add host</button></div>
          </form>
        </section>
        <section class="mh-card">
          <div class="mh-card-header"><h2>Permissions</h2>@if (data()?.selected; as s) {<span class="mh-muted">{{ s.name }}</span>}</div>
          @if (data()?.selected; as s) {
            <form class="mh-form" (submit)="savePermissions($event, s)">
              <div class="mh-checks">@for (p of permissions; track p[0]) {<label class="mh-check"><input type="checkbox" [name]="p[0]" value="1" [checked]="data()!.granted[p[0]]"> {{ p[1] }}</label>}</div>
              <div class="mh-form-actions"><button class="mh-btn">Save permissions</button></div>
            </form>
          } @else { <mh-empty heading="Pick a host" text="Choose Permissions next to a host to see what they may do." /> }
        </section>
      </div>
    </mh-page>`
})
export class HostsPage extends PageBase<any> {
  permissions = HOST_PERMISSIONS;
  async fetch() {
    if (!this.backend.token()) return null;
    const hostId = this.params['host_id'];
    const [hosts, contacts, sub, , perms] = await Promise.all([
      settled(this.backend.call(this.api.hosts.listHosts())), settled(this.backend.call(this.api.contacts.listContacts({ limit: 100, page: 1, exclude_hosts: 1 }))),
      settled(this.backend.call(this.api.subscriptions.mySubscription())), settled(this.backend.call(this.api.hosts.listHostPermissions())),
      hostId ? settled(this.backend.call(this.api.hosts.getHostPermissions({ host_id: num(hostId) || hostId }))) : Promise.resolve({ data: undefined, error: undefined })
    ]);
    const err = hosts.error || perms.error;
    if (err) this.error.set(err);
    const list = listFrom(hosts.data, ['hosts']).map(x => ({ id: first(x, ['host_id', 'id'], ''), name: contactName(x), email: text(x.email, '') }));
    const p = objFrom(perms.data, ['permissions', 'host_permissions', 'data']);
    return {
      hosts: list,
      contacts: listFrom(contacts.data, ['contacts']).map(c => ({ id: c.id, label: contactName(c) + (c.email ? ` · ${c.email}` : '') })),
      subscriptionId: String(first(objFrom(sub.data, ['subscription', 'data']), ['subscription_id', 'id'], '')),
      selected: hostId ? list.find(h => String(h.id) === hostId) || { id: hostId, name: `Host ${hostId}`, email: '' } : null,
      granted: Object.fromEntries(HOST_PERMISSIONS.map(([k]) => [k, bool(p[k])])) as Record<string, boolean>
    };
  }
  addHost(e: Event) { const v = this.values(e); this.run(() => this.backend.call(this.api.hosts.addHost({ subscription_id: num(v['subscription_id']) || v['subscription_id'], usercontact_id: num(v['usercontact_id']) })), 'Host added.'); }
  removeHost(h: any) { this.run(() => this.backend.call(this.api.hosts.deleteHost({ host_id: num(h.id) })), 'Host removed.', { confirm: `Remove ${h.name} as a host? The licence becomes free.` }); }
  savePermissions(e: Event, s: any) {
    const v = this.values(e);
    this.run(() => this.backend.call(this.api.hosts.saveHostPermissions({ host_id: num(s.id), ...Object.fromEntries(HOST_PERMISSIONS.map(([k]) => [k, bool(v[k]) ? 1 : 0])) })), 'Permissions saved.');
  }
}
