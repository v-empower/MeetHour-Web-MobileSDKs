import { useEffect, useRef } from 'react';

import { client } from '../backend';
import { Empty, Form, Loading, NotConnected, Page, Pager, Tabs, settled, useAction, useLoad, useSession } from '../ui';
import { HOST_PERMISSIONS, arr, bool, contactName, first, listFrom, num, objFrom, text } from '../util';

function parseCsv(csv: string) {
  const lines = String(csv || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].split(',').map(h => h.trim().toLowerCase());
  const hasHeader = head.includes('email');
  const cols = hasHeader ? head : ['firstname', 'lastname', 'email', 'phone'];
  return (hasHeader ? lines.slice(1) : lines).map(line => {
    const cells = line.split(',');
    return Object.fromEntries(cols.map((k, i) => [k, (cells[i] || '').trim()]));
  });
}

const ids = (v: unknown) => arr(v).map(Number).filter(Boolean);

export function Contacts({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const tab = params.tab === 'groups' ? 'groups' : 'contacts';
  const page = Math.max(1, num(params.page, 1));
  const search = params.q || '';
  const dialog = useRef<HTMLDialogElement>(null);
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token) return null;
    const [list, groups, members] = await Promise.all([
      settled(search ? client.contacts.searchContacts({ search_string: search }) : client.contacts.listContacts({ limit: 20, page, exclude_hosts: 0 })),
      settled(client.contacts.listGroups()),
      params.group_id ? settled(client.contacts.listGroupContacts({ group_id: num(params.group_id) || params.group_id, limit: 100, page: 1 })) : Promise.resolve({ data: undefined, error: undefined })
    ]);
    const g = listFrom(groups.data, ['groups', 'contact_groups']);
    return {
      error: list.error || groups.error || members.error,
      contacts: listFrom(list.data, ['contacts', 'data']),
      total: Math.max(1, num(first(list.data || {}, ['total_pages'], 1), 1)),
      groups: g,
      members: listFrom(members.data, ['contacts', 'group_contacts']),
      group: params.group_id ? g.find(x => String(x.id) === params.group_id) || { id: params.group_id, name: `Group ${params.group_id}` } : null
    };
  }, [s.token, page, search, params.group_id]);
  const act = useAction(reload);
  const editing = params.edit && data ? data.contacts.find(c => String(c.id) === params.edit) : null;
  useEffect(() => { if (editing && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [editing]);
  const closeDialog = () => { dialog.current?.close(); if (params.edit) window.location.hash = '#/contacts'; };
  return (
    <Page title="Contacts" subtitle="People you can invite to meetings." errors={[act.error, error, data?.error]} notice={act.notice}
      methods={['contacts.listContacts', 'contacts.searchContacts', 'contacts.addContact', 'contacts.editContact', 'contacts.deleteContact', 'contacts.listGroups', 'contacts.addGroup', 'contacts.editGroup',
        'contacts.deleteGroup', 'contacts.listGroupContacts', 'contacts.addContactsToGroup', 'contacts.removeContactsFromGroup', 'contacts.importGroupContacts']}>
      <section className="mh-card">
        <Tabs current={tab} items={[['contacts', 'Contacts', '#/contacts'], ['groups', 'Groups', '#/contacts?tab=groups']]} />
        {tab === 'contacts' ? <>
          <div className="mh-row mh-between mh-mb">
            <Form className="mh-row" onValues={v => { window.location.hash = v.q ? `#/contacts?q=${encodeURIComponent(v.q)}` : '#/contacts'; }}>
              <label className="mh-sr-only" htmlFor="c-q">Search contacts</label>
              <input className="mh-input" id="c-q" name="q" type="search" placeholder="Search by name or email" defaultValue={search} />
              <button className="mh-btn mh-btn-secondary">Search</button>
            </Form>
            <button type="button" className="mh-btn" disabled={!s.token} onClick={() => dialog.current?.showModal()}>Add contact</button>
          </div>
          {!s.token ? <NotConnected what="your contacts" /> : loading ? <Loading /> : !data?.contacts.length ? <Empty heading={search ? `No contact matches "${search}"` : 'No contacts yet'} text="Add people you invite often." /> : <>
            <Form onValues={v => act.run(async () => {
              if (!ids(v.contact_ids).length) throw new Error('Select at least one contact.');
              await client.contacts.addContactsToGroup({ group_id: num(v.group_id) || v.group_id, contact_id: ids(v.contact_ids) as any }); // the API takes an array here; SDK 2.1.0 types it as one id
            }, 'Contacts added to the group.')}>
              <div className="mh-table-wrap"><table className="mh-table">
                <thead><tr><th><span className="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Phone</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
                <tbody>{data.contacts.map(c => (
                  <tr key={c.id}>
                    <td><input type="checkbox" name="contact_ids" value={c.id} aria-label={`Select ${contactName(c)}`} /></td>
                    <td>{contactName(c)}</td><td>{text(c.email, '')}</td><td>{text(c.phone)}</td>
                    <td className="mh-actions">
                      <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/contacts?edit=${c.id}`}>Edit</a>{' '}
                      <button type="button" className="mh-btn mh-btn-sm mh-btn-ghost" onClick={async () => {
                        if (await window.MH.confirm(`Delete ${contactName(c)}?`)) act.run(() => client.contacts.deleteContact({ contact_id: num(c.id) }), 'Contact deleted.');
                      }}>Delete</button>
                    </td>
                  </tr>
                ))}</tbody>
              </table></div>
              <div className="mh-row mh-mt">
                <label htmlFor="bulk-group">Add selected to group</label>
                <select className="mh-select" id="bulk-group" name="group_id" required>{data.groups.map(g => <option key={g.id} value={g.id}>{text(g.name)}</option>)}</select>
                <button className="mh-btn mh-btn-secondary" disabled={!data.groups.length}>Add to group</button>
              </div>
            </Form>
            {!search && <Pager base="#/contacts" page={page} total={data.total} />}
          </>}
          <dialog className="mh-modal" ref={dialog} onCancel={closeDialog}>
            <Form key={editing ? editing.id : 'new'} onValues={async v => {
              const ok = await act.run(() => (editing
                ? client.contacts.editContact({ contact_id: num(editing.id), firstname: v.firstname, lastname: v.lastname, email: v.email, phone: v.phone })
                : client.contacts.addContact({ firstname: v.firstname, lastname: v.lastname, email: v.email, phone: v.phone, is_show_portal: 1 })), editing ? 'Contact saved.' : 'Contact added.');
              if (ok) closeDialog();
            }}>
              <div className="mh-modal-body mh-form">
                <h2>{editing ? 'Edit contact' : 'Add contact'}</h2>
                <div className="mh-form-row">
                  <div className="mh-field"><label htmlFor="m-first">First name</label><input className="mh-input" id="m-first" name="firstname" required defaultValue={editing ? first(editing, ['firstname', 'first_name'], '') : ''} /></div>
                  <div className="mh-field"><label htmlFor="m-last">Last name</label><input className="mh-input" id="m-last" name="lastname" defaultValue={editing ? first(editing, ['lastname', 'last_name'], '') : ''} /></div>
                </div>
                <div className="mh-field"><label htmlFor="m-email">Email</label><input className="mh-input" id="m-email" name="email" type="email" required defaultValue={editing?.email || ''} /></div>
                <div className="mh-field"><label htmlFor="m-phone">Phone</label><input className="mh-input" id="m-phone" name="phone" defaultValue={editing ? text(editing.phone, '') : ''} /></div>
              </div>
              <div className="mh-modal-footer"><button type="button" className="mh-btn mh-btn-secondary" onClick={closeDialog}>Cancel</button><button type="submit" className="mh-btn">Save</button></div>
            </Form>
          </dialog>
        </> : (
          <div className="mh-grid mh-grid-2">
            <div>
              {!s.token ? <NotConnected what="your groups" /> : loading ? <Loading /> : !data?.groups.length ? <Empty heading="No groups yet" text="Groups let you invite several people at once." /> : (
                <div className="mh-table-wrap"><table className="mh-table">
                  <thead><tr><th>Group</th><th>Contacts</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
                  <tbody>{data.groups.map(g => (
                    <tr key={g.id}>
                      <td><strong>{text(g.name)}</strong>{g.description && <><br /><span className="mh-muted">{g.description}</span></>}</td>
                      <td>{text(first(g, ['contacts_count', 'total_contacts'], null))}</td>
                      <td className="mh-actions">
                        <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/contacts?tab=groups&group_id=${g.id}`}>Open</a>{' '}
                        <Form style={{ display: 'inline' }} confirm={`Delete the group ${g.name}? Its contacts stay.`} onValues={() => act.run(() => client.contacts.deleteGroup({ group_id: num(g.id) || g.id }), 'Group deleted.')}><button className="mh-btn mh-btn-sm mh-btn-ghost">Delete</button></Form>
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
              <Form className="mh-form mh-card mh-mt" onValues={v => act.run(() => client.contacts.addGroup({ name: v.name, description: v.description }), 'Group added.')}>
                <h3>Add group</h3>
                <div className="mh-field"><label htmlFor="g-name">Name</label><input className="mh-input" id="g-name" name="name" required /></div>
                <div className="mh-field"><label htmlFor="g-desc">Description</label><input className="mh-input" id="g-desc" name="description" /></div>
                <div className="mh-form-actions"><button className="mh-btn" disabled={!s.token}>Add group</button></div>
              </Form>
            </div>
            <div>
              {data?.group ? (
                <div className="mh-card">
                  <div className="mh-card-header"><h3>{text(data.group.name)}</h3></div>
                  <Form className="mh-form" onValues={v => act.run(() => client.contacts.editGroup({ group_id: num(data.group.id) || data.group.id, name: v.name, description: v.description }), 'Group saved.')}>
                    <div className="mh-form-row">
                      <div className="mh-field"><label htmlFor="eg-name">Name</label><input className="mh-input" id="eg-name" name="name" required defaultValue={data.group.name} /></div>
                      <div className="mh-field"><label htmlFor="eg-desc">Description</label><input className="mh-input" id="eg-desc" name="description" defaultValue={data.group.description || ''} /></div>
                    </div>
                    <div className="mh-form-actions"><button className="mh-btn mh-btn-secondary mh-btn-sm">Rename</button></div>
                  </Form>
                  <Form className="mh-mt" onValues={v => act.run(async () => {
                    if (!ids(v.contact_ids).length) throw new Error('Select at least one contact.');
                    await client.contacts.removeContactsFromGroup({ group_id: num(data.group.id) || data.group.id, contact_id: ids(v.contact_ids) as any }); // the API takes an array here; SDK 2.1.0 types it as one id
                  }, 'Contacts removed from the group.')}>
                    {!data.members.length ? <p className="mh-muted">No contacts in this group.</p> : <>
                      <div className="mh-checks">{data.members.map(m => <label key={m.id || m.contact_id} className="mh-check"><input type="checkbox" name="contact_ids" value={m.id || m.contact_id} /> {contactName(m)} <span className="mh-muted">{text(m.email, '')}</span></label>)}</div>
                      <div className="mh-form-actions"><button className="mh-btn mh-btn-sm mh-btn-ghost">Remove selected</button></div>
                    </>}
                  </Form>
                  <Form className="mh-form mh-mt" onValues={v => act.run(() => client.contacts.importGroupContacts({ group_id: num(data.group.id) || data.group.id, csv: v.csv, contacts: parseCsv(v.csv) }), 'Contacts imported.')}>
                    <div className="mh-field"><label htmlFor="csv">Import CSV into this group</label>
                      <textarea className="mh-textarea mh-mono" id="csv" name="csv" rows={4} placeholder={'firstname,lastname,email,phone\nAda,Lovelace,ada@example.com,'} />
                      <span className="mh-hint">Paste rows, or pick a file: <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={e => {
                        const f = e.target.files?.[0];
                        if (f) f.text().then(t => { (document.getElementById('csv') as HTMLTextAreaElement).value = t; });
                      }} /></span>
                    </div>
                    <div className="mh-form-actions"><button className="mh-btn mh-btn-sm">Import</button></div>
                  </Form>
                </div>
              ) : <Empty heading="Open a group" text="See its contacts, rename it, remove contacts or import a CSV." />}
            </div>
          </div>
        )}
      </section>
    </Page>
  );
}

export function Hosts({ params }: { params: Record<string, string> }) {
  const s = useSession();
  const { data, error, loading, reload } = useLoad(async () => {
    if (!s.token) return null;
    const [hosts, contacts, sub, , perms] = await Promise.all([
      settled(client.hosts.listHosts()), settled(client.contacts.listContacts({ limit: 100, page: 1, exclude_hosts: 1 })), settled(client.subscriptions.mySubscription()),
      settled(client.hosts.listHostPermissions()),
      params.host_id ? settled(client.hosts.getHostPermissions({ host_id: num(params.host_id) || params.host_id })) : Promise.resolve({ data: undefined, error: undefined })
    ]);
    const list = listFrom(hosts.data, ['hosts']).map(x => ({ id: first(x, ['host_id', 'id'], ''), name: contactName(x), email: text(x.email, '') }));
    const p = objFrom(perms.data, ['permissions', 'host_permissions', 'data']);
    return {
      error: hosts.error || perms.error,
      hosts: list,
      contacts: listFrom(contacts.data, ['contacts']),
      subscriptionId: first(objFrom(sub.data, ['subscription', 'data']), ['subscription_id', 'id'], ''),
      selected: params.host_id ? list.find(h => String(h.id) === params.host_id) || { id: params.host_id, name: `Host ${params.host_id}`, email: '' } : null,
      granted: Object.fromEntries(HOST_PERMISSIONS.map(([k]) => [k, bool(p[k])]))
    };
  }, [s.token, params.host_id]);
  const act = useAction(reload);
  return (
    <Page title="Hosts" subtitle="Licensed hosts on your subscription and what they may do." errors={[act.error, error, data?.error]} notice={act.notice}
      methods={['hosts.listHosts', 'hosts.addHost', 'hosts.editHost', 'hosts.deleteHost', 'hosts.listHostPermissions', 'hosts.getHostPermissions', 'hosts.saveHostPermissions', 'contacts.listContacts', 'subscriptions.mySubscription']}>
      <div className="mh-grid mh-grid-2">
        <section className="mh-card">
          <div className="mh-card-header"><h2>Hosts</h2></div>
          {!s.token ? <NotConnected what="your hosts" /> : loading ? <Loading /> : !data?.hosts.length ? <Empty heading="No hosts yet" text="Hosts are contacts with a licence on your subscription." /> : (
            <div className="mh-table-wrap"><table className="mh-table">
              <thead><tr><th>Host</th><th><span className="mh-sr-only">Actions</span></th></tr></thead>
              <tbody>{data.hosts.map(h => (
                <tr key={h.id}><td><strong>{h.name}</strong><br /><span className="mh-muted">{h.email}</span></td>
                  <td className="mh-actions">
                    <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`#/hosts?host_id=${h.id}`}>Permissions</a>{' '}
                    <Form style={{ display: 'inline' }} confirm={`Remove ${h.name} as a host? The licence becomes free.`} onValues={() => act.run(() => client.hosts.deleteHost({ host_id: num(h.id) }), 'Host removed.')}><button className="mh-btn mh-btn-sm mh-btn-ghost">Remove</button></Form>
                  </td></tr>
              ))}</tbody>
            </table></div>
          )}
          <Form key={String(data?.subscriptionId)} className="mh-form mh-mt" onValues={v => act.run(() => client.hosts.addHost({ subscription_id: num(v.subscription_id) || v.subscription_id, usercontact_id: num(v.usercontact_id) }), 'Host added.')}>
            <h3>Add host from contacts</h3>
            <div className="mh-form-row">
              <div className="mh-field"><label htmlFor="h-contact">Contact</label><select className="mh-select" id="h-contact" name="usercontact_id" required>
                {(data?.contacts || []).map(c => <option key={c.id} value={c.id}>{contactName(c)}{c.email ? ` · ${c.email}` : ''}</option>)}</select></div>
              <div className="mh-field"><label htmlFor="h-sub">Subscription ID</label><input className="mh-input" id="h-sub" name="subscription_id" required defaultValue={data?.subscriptionId} /></div>
            </div>
            <div className="mh-form-actions"><button className="mh-btn" disabled={!s.token || !data?.contacts.length}>Add host</button></div>
          </Form>
        </section>
        <section className="mh-card">
          <div className="mh-card-header"><h2>Permissions</h2>{data?.selected && <span className="mh-muted">{data.selected.name}</span>}</div>
          {!data?.selected ? <Empty heading="Pick a host" text="Choose Permissions next to a host to see what they may do." /> : (
            <Form key={data.selected.id} className="mh-form" onValues={v => act.run(() => client.hosts.saveHostPermissions({
              host_id: num(data.selected!.id), ...Object.fromEntries(HOST_PERMISSIONS.map(([k]) => [k, bool(v[k]) ? 1 : 0]))
            }), 'Permissions saved.')}>
              <div className="mh-checks">{HOST_PERMISSIONS.map(([k, l]) => <label key={k} className="mh-check"><input type="checkbox" name={k} value="1" defaultChecked={data.granted[k]} /> {l}</label>)}</div>
              <div className="mh-form-actions"><button className="mh-btn">Save permissions</button></div>
            </Form>
          )}
        </section>
      </div>
    </Page>
  );
}
