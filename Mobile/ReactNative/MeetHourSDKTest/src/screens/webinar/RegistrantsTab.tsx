import React, {useCallback, useEffect, useState} from 'react';
import {Pressable, Share, StyleSheet, Text, View} from 'react-native';
import ButtonComponent from '../../components/ButtonComponent';
import {
  Card,
  CardTitle,
  Choice,
  Code,
  Empty,
  Field,
  KeyValue,
  LinkButton,
  Loading,
  Notice,
  confirm,
  formatDay,
  parseApiDate,
  text,
  layout,
} from '../../components/ui';
import {describeError, listFrom, run} from '../../services/session';
import {pickFile, readText} from '../../services/files';
import styles, {colors} from '../../styles/styles';
import {parseRegistrantLines, registrantName, useTabState} from './common';

const when = (v: unknown) => {
  const d = parseApiDate(v);
  return d ? formatDay(d) : text(v);
};

type Panel = 'none' | 'add' | 'import' | 'export';

/** Registrants: list, view/join link, resend, delete (one or many), add, import (paste, CSV or a group), export CSV. */
export default function RegistrantsTab({room}: {room: string}) {
  const {loading, error, setError, info, guard, act} = useTabState();
  const [rows, setRows] = useState<any[]>([]);
  const [selected, setSelected] = useState<any[]>([]);
  const [viewing, setViewing] = useState<any>();
  const [panel, setPanel] = useState<Panel>('none');
  const [person, setPerson] = useState({first_name: '', last_name: '', email: ''});
  const [paste, setPaste] = useState('');
  const [groups, setGroups] = useState<any[]>([]);
  const [groupId, setGroupId] = useState<string>('');
  const [imported, setImported] = useState<any>();
  const [csv, setCsv] = useState('');

  const load = useCallback(
    () =>
      guard(async () => {
        const params = {room};
        const list = listFrom(await run('webinars.listRegistrants', params, c => c.webinars.listRegistrants(params)), ['registrants']);
        setRows(list);
        setSelected(previous => previous.filter(id => list.some(r => r.id === id)));
      }),
    [guard, room],
  );

  useEffect(() => {
    load();
  }, [load]);

  const view = async (r: any) => {
    const params = {room, registrant_id: r.id};
    try {
      const response: any = await run('webinars.viewRegistrant', params, c => c.webinars.viewRegistrant(params));
      setViewing(response?.registrant ?? r);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const resend = (r: any) =>
    act('Confirmation e-mail sent again.', async () => {
      const params = {room, registrant_id: r.id};
      await run('webinars.resendRegistrantEmail', params, c => c.webinars.resendRegistrantEmail(params));
    });

  const remove = async (ids: any[]) => {
    const ok = await confirm(
      ids.length === 1 ? 'Delete registrant?' : `Delete ${ids.length} registrants?`,
      'Their personal join links stop working. This cannot be undone.',
      'Delete',
    );
    if (!ok) {
      return;
    }
    await act('Deleted.', async () => {
      const params = {room, registrant_ids: ids};
      await run('webinars.deleteRegistrants', params, c => c.webinars.deleteRegistrants(params));
    });
    setSelected([]);
    setViewing(undefined);
    load();
  };

  const add = async () => {
    await act('Registered. Meet Hour e-mails them their join link.', async () => {
      const params = {room, ...person};
      await run('webinars.createRegistrant', params, c => c.webinars.createRegistrant(params));
      setPerson({first_name: '', last_name: '', email: ''});
      setPanel('none');
    });
    load();
  };

  const openImport = async () => {
    setPanel('import');
    setImported(undefined);
    try {
      setGroups(listFrom(await run('contacts.listGroups', {}, c => c.contacts.listGroups()), ['groups', 'contact_groups']));
    } catch {
      // Pasting still works without groups.
    }
  };

  const loadCsv = async () => {
    try {
      const file = await pickFile('csv');
      if (file) {
        setPaste(await readText(file));
      }
    } catch (e) {
      setError(describeError(e));
    }
  };

  const runImport = async () => {
    const people = parseRegistrantLines(paste);
    const params = {
      room,
      ...(people.length ? {registrants: people} : {}),
      ...(groupId ? {contact_group_id: Number(groupId) || groupId} : {}),
    };
    try {
      setImported(await run('webinars.importRegistrants', params, c => c.webinars.importRegistrants(params)));
      setPaste('');
      load();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const exportCsv = async () => {
    const params = {room};
    try {
      const text_ = await run('webinars.exportRegistrants', params, async c => String(await c.webinars.exportRegistrants(params)));
      setCsv(text_);
      setPanel('export');
    } catch (e) {
      setError(describeError(e));
    }
  };

  const toggle = (id: any) => setSelected(previous => (previous.includes(id) ? previous.filter(x => x !== id) : [...previous, id]));
  const errors = listFrom(imported, ['errors']);
  const joinLink = text(viewing?.join_url, '');

  return (
    <View>
      <View style={layout.wrap}>
        <View style={layout.gap8}>
          <ButtonComponent title="Add registrant" onPress={() => setPanel(panel === 'add' ? 'none' : 'add')} />
        </View>
        <View style={layout.gap8}>
          <ButtonComponent title="Import" variant="secondary" onPress={openImport} />
        </View>
        <View style={layout.gap8}>
          <ButtonComponent title="Export CSV" variant="secondary" onPress={exportCsv} />
        </View>
        {selected.length ? <ButtonComponent title={`Delete ${selected.length}`} variant="danger" onPress={() => remove(selected)} /> : null}
      </View>
      <View style={layout.mv12}>
        {error ? <Notice message={error} /> : null}
        {info ? <Notice kind="success" message={info} /> : null}
      </View>
      {panel === 'add' ? (
        <Card>
          <CardTitle>New registrant</CardTitle>
          <Field label="First name" value={person.first_name} onChangeText={v => setPerson({...person, first_name: v})} />
          <Field label="Last name" value={person.last_name} onChangeText={v => setPerson({...person, last_name: v})} />
          <Field label="Registrant email" keyboardType="email-address" value={person.email} onChangeText={v => setPerson({...person, email: v})} />
          <ButtonComponent title="Register" disabled={!person.first_name.trim() || !person.email.includes('@')} onPress={add} />
        </Card>
      ) : null}
      {panel === 'import' ? (
        <Card>
          <CardTitle>Import registrants</CardTitle>
          <Field
            label="One person per line: first name, last name, e-mail"
            placeholder="Priya,Shah,priya@example.com"
            value={paste}
            onChangeText={setPaste}
            multiline
          />
          <LinkButton title="Load a CSV file" onPress={loadCsv} />
          {groups.length ? (
            <Choice
              label="Or a contact group"
              options={[{value: '', label: 'None'}, ...groups.map(g => ({value: String(g.id), label: text(g.name, 'Group')}))]}
              value={groupId}
              onChange={setGroupId}
            />
          ) : null}
          <ButtonComponent title="Run import" disabled={!paste.trim() && !groupId} onPress={runImport} />
          {imported ? (
            <View style={layout.mt8}>
              <CardTitle>Import finished</CardTitle>
              <KeyValue
                rows={[
                  ['Added', text(imported.added, '0')],
                  ['Already registered', text(imported.already, '0')],
                  ['Skipped', text(imported.skipped, '0')],
                  ['Errors', String(errors.length)],
                ]}
              />
              {errors.slice(0, 5).map((e: any, i: number) => (
                <Text key={i} style={{color: colors.danger}}>
                  {text(e.email)}: {text(e.message)}
                </Text>
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}
      {panel === 'export' ? (
        <Card>
          <View style={layout.row}>
            <View style={layout.flex}>
              <CardTitle>Registrants CSV</CardTitle>
            </View>
            <LinkButton title="Share" onPress={() => Share.share({message: csv, title: `registrants-${room}.csv`})} />
            <LinkButton title="Close" onPress={() => setPanel('none')} />
          </View>
          <Code value={csv} />
        </Card>
      ) : null}
      {viewing ? (
        <Card>
          <View style={layout.row}>
            <View style={layout.flex}>
              <CardTitle>{registrantName(viewing)}</CardTitle>
            </View>
            <LinkButton title="Close" onPress={() => setViewing(undefined)} />
          </View>
          <KeyValue
            rows={[
              ['E-mail', viewing.email],
              ['Registered', viewing.registered_at],
              ['Source', viewing.source],
              ['Join link', joinLink],
            ]}
          />
          <Text style={styles.cardSubtitle}>The join link is personal: don't share it.</Text>
        </Card>
      ) : null}
      <Card flush>
        {loading && rows.length === 0 ? <Loading /> : null}
        {!loading && rows.length === 0 && !error ? <Empty message="No registrants yet." /> : null}
        {rows.map(r => {
          const checked = selected.includes(r.id);
          return (
            <View key={String(r.id ?? r.email)} style={layout.item}>
              <View style={layout.row}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{checked}}
                  accessibilityLabel={`Select ${registrantName(r)}`}
                  onPress={() => toggle(r.id)}
                  hitSlop={8}
                  style={[local.check, checked && local.checked]}
                />
                <View style={layout.flex}>
                  <Text style={layout.itemTitle}>{registrantName(r)}</Text>
                  <Text style={styles.cardSubtitle}>
                    {text(r.email)} · {when(r.registered_at)}
                  </Text>
                </View>
              </View>
              <View style={layout.wrap}>
                <LinkButton title="View" onPress={() => view(r)} />
                <LinkButton title="Resend e-mail" onPress={() => resend(r)} />
                <LinkButton title="Delete" danger onPress={() => remove([r.id])} />
              </View>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const local = StyleSheet.create({
  check: {width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.primary, marginRight: 12},
  checked: {backgroundColor: colors.primary},
});
