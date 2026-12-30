import React, {useCallback, useEffect, useState} from 'react';
import {Text, TextInput, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {Card, CardTitle, ConnectFirst, Empty, LinkButton, Loading, Notice, Page, Row, Tabs, confirm, text, layout} from '../components/ui';
import {describeError, listFrom, run, useSession} from '../services/session';
import styles from '../styles/styles';

const name = (c: any) => `${text(c.first_name ?? c.firstname, '')} ${text(c.last_name ?? c.lastname, '')}`.trim() || text(c.email);

/** Contacts and groups: search, add, edit, delete. */
export default function ContactsScreen() {
  const {connected} = useSession();
  const [tab, setTab] = useState(0);
  const [contacts, setContacts] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [members, setMembers] = useState<{group: any; list: any[]}>();
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState<{id?: number; firstname: string; lastname: string; email: string}>();

  const guard = async (body: () => Promise<void>) => {
    setLoading(true);
    setError(undefined);
    try {
      await body();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  };

  const loadContacts = useCallback(
    (term: string) =>
      guard(async () => {
        if (term.trim()) {
          const params = {search_string: term.trim()};
          setContacts(listFrom(await run('contacts.searchContacts', params, c => c.contacts.searchContacts(params)), ['usercontacts', 'contacts', 'data']));
        } else {
          const params = {limit: 50, page: 1, exclude_hosts: 0};
          setContacts(listFrom(await run('contacts.listContacts', params, c => c.contacts.listContacts(params)), ['contacts']));
        }
      }),
    [],
  );

  const loadGroups = useCallback(
    () =>
      guard(async () => {
        setGroups(listFrom(await run('contacts.listGroups', {}, c => c.contacts.listGroups({})), ['groups', 'contact_groups']));
      }),
    [],
  );

  useEffect(() => {
    if (connected) {
      tab === 0 ? loadContacts('') : loadGroups();
    }
  }, [connected, tab, loadContacts, loadGroups]);

  // Saving has its own flag, so the form isn't blocked while the list loads.
  const save = async () => {
    if (!form) {
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      const {id, ...fields} = form;
      if (id) {
        const params = {...fields, contact_id: id};
        await run('contacts.editContact', params, c => c.contacts.editContact(params));
      } else {
        await run('contacts.addContact', fields, c => c.contacts.addContact(fields));
      }
      setForm(undefined);
    } catch (e) {
      setError(describeError(e));
      return;
    } finally {
      setSaving(false);
    }
    await loadContacts('');
  };

  const remove = async (contact: any) => {
    if (!(await confirm('Delete contact?', `Deletes ${text(contact.email)} from your contacts.`, 'Delete'))) {
      return;
    }
    await guard(async () => {
      const params = {contact_id: contact.id};
      await run('contacts.deleteContact', params, c => c.contacts.deleteContact(params));
      await loadContacts('');
    });
  };

  const openGroup = (group: any) =>
    guard(async () => {
      const params = {group_id: group.id};
      const response = await run('contacts.listGroupContacts', params, c => c.contacts.listGroupContacts(params));
      setMembers({group, list: listFrom(response, ['contacts', 'group_contacts'])});
    });

  return (
    <Page
      title="Contacts"
      subtitle="People you can invite to meetings."
      sdkMethods={[
        'contacts.listContacts',
        'contacts.searchContacts',
        'contacts.addContact',
        'contacts.editContact',
        'contacts.deleteContact',
        'contacts.listGroups',
        'contacts.listGroupContacts',
      ]}
      onRefresh={connected ? () => (tab === 0 ? loadContacts(search) : loadGroups()) : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          <Tabs labels={['Contacts', 'Groups']} selected={tab} onChange={setTab} />
          {error ? <Notice message={error} /> : null}
          {tab === 0 ? (
            <>
              {form ? (
                <Card>
                  <CardTitle>{form.id ? 'Edit contact' : 'Add contact'}</CardTitle>
                  <Text style={styles.label}>First name</Text>
                  <TextInput accessibilityLabel="First name" style={styles.input} value={form.firstname} onChangeText={v => setForm({...form, firstname: v})} />
                  <Text style={styles.label}>Last name</Text>
                  <TextInput accessibilityLabel="Last name" style={styles.input} value={form.lastname} onChangeText={v => setForm({...form, lastname: v})} />
                  <Text style={styles.label}>Email</Text>
                  <TextInput
                    accessibilityLabel="Email"
                    style={styles.input}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={form.email}
                    onChangeText={v => setForm({...form, email: v})}
                  />
                  <ButtonComponent title="Save" isLoading={saving} disabled={!form.firstname || !form.email.includes('@')} onPress={save} />
                  <ButtonComponent title="Cancel" variant="ghost" onPress={() => setForm(undefined)} />
                </Card>
              ) : (
                <ButtonComponent title="Add contact" variant="secondary" onPress={() => setForm({firstname: '', lastname: '', email: ''})} />
              )}
              <TextInput
                accessibilityLabel="Search contacts"
                placeholder="Search contacts"
                style={[styles.input, layout.mv12]}
                value={search}
                onChangeText={setSearch}
                returnKeyType="search"
                onSubmitEditing={() => loadContacts(search)}
              />
              <Card flush>
                {loading && contacts.length === 0 ? <Loading /> : null}
                {!loading && contacts.length === 0 ? <Empty message="No contacts yet." /> : null}
                {contacts.map(c => (
                  <Row
                    key={String(c.id)}
                    title={name(c)}
                    subtitle={text(c.email)}
                    right={
                      <View style={layout.row}>
                        <LinkButton
                          title="Edit"
                          onPress={() => setForm({id: c.id, firstname: text(c.first_name, ''), lastname: text(c.last_name, ''), email: text(c.email, '')})}
                        />
                        <LinkButton title="Delete" danger onPress={() => remove(c)} />
                      </View>
                    }
                  />
                ))}
              </Card>
            </>
          ) : (
            <Card flush>
              {!loading && groups.length === 0 ? <Empty message="No groups yet." /> : null}
              {groups.map(g => (
                <View key={String(g.id)}>
                  <Row title={text(g.name, 'Group')} onPress={() => openGroup(g)} />
                  {members && members.group.id === g.id
                    ? members.list.length
                      ? members.list.map(m => <Row key={String(m.id ?? m.email)} title={`  ${name(m)}`} subtitle={text(m.email)} />)
                      : <Empty message="No contacts in this group." />
                    : null}
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </Page>
  );
}
