import React, {useCallback, useEffect, useState} from 'react';
import {Share, Text, View} from 'react-native';
import {MeetHourApiError} from 'react-native-meet-hour-sdk';
import ButtonComponent from '../../components/ButtonComponent';
import {Card, CardTitle, Choice, Empty, Field, LinkButton, Loading, Notice, SwitchRow, confirm, text, layout} from '../../components/ui';
import {describeError, listFrom, run} from '../../services/session';
import styles from '../../styles/styles';
import {WEBINAR_ROLES, useTabState} from './common';

const ROLE_OPTIONS = WEBINAR_ROLES.map(r => ({value: r as string, label: r}));
type Destination = 'main' | 'backstage';
const DESTINATIONS: {value: Destination; label: string}[] = [
  {value: 'main', label: 'Main stage'},
  {value: 'backstage', label: 'Backstage'},
];

/** People with a role on the webinar (participants API, portal PR #1581). On a server without it: an info notice. */
export default function PeopleTab({room}: {room: string}) {
  const {loading, setLoading, error, setError, info, act} = useTabState();
  const [people, setPeople] = useState<any[]>([]);
  const [notDeployed, setNotDeployed] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('panelist');
  const [destination, setDestination] = useState<Destination>('main');
  const [notify, setNotify] = useState(true);
  const [editing, setEditing] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const params = {room};
      setPeople(listFrom(await run('webinars.listParticipants', params, c => c.webinars.listParticipants(params)), ['participants']));
      setNotDeployed(false);
    } catch (e) {
      // 404 for the path: this Meet Hour server doesn't have the participants endpoints yet.
      if (e instanceof MeetHourApiError && e.status === 404) {
        setNotDeployed(true);
      } else {
        setError(describeError(e));
      }
    } finally {
      setLoading(false);
    }
  }, [room, setError, setLoading]);

  useEffect(() => {
    load();
  }, [load]);

  const apply = (response: any) => {
    const list = listFrom(response, ['participants']);
    if (list.length || Array.isArray(response?.participants)) {
      setPeople(list);
    }
  };

  const add = () =>
    act('Added.', async () => {
      const params = {
        room,
        name: name.trim(),
        ...(email.trim() ? {email: email.trim()} : {}),
        role,
        initial_destination: destination,
        notify,
      };
      apply(await run('webinars.addParticipant', params, c => c.webinars.addParticipant(params)));
      setName('');
      setEmail('');
    });

  const update = (p: any, change: {role?: string; initial_destination?: Destination}) =>
    act('Saved.', async () => {
      const params = {room, participant_id: p.id, ...change};
      apply(await run('webinars.updateParticipant', params, c => c.webinars.updateParticipant(params)));
    });

  const remove = async (p: any) => {
    const ok = await confirm(`Remove ${text(p.name)}?`, 'Their join link stops working and they get a cancellation e-mail.', 'Remove');
    if (!ok) {
      return;
    }
    await act('Removed.', async () => {
      const params = {room, participant_id: p.id};
      apply(await run('webinars.removeParticipant', params, c => c.webinars.removeParticipant(params)));
    });
  };

  if (loading) {
    return <Loading />;
  }
  if (notDeployed) {
    return (
      <Notice
        kind="info"
        message="Managing people on an existing webinar isn't available on this Meet Hour server yet. It arrives with the participants API (webinar/participants/*)."
      />
    );
  }

  return (
    <View>
      {error ? <Notice message={error} /> : null}
      {info ? <Notice kind="success" message={info} /> : null}
      <Card>
        <CardTitle>Add a person</CardTitle>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="E-mail (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" />
        <Choice label="Role" options={ROLE_OPTIONS} value={role} onChange={setRole} />
        <Choice label="Starts in" options={DESTINATIONS} value={destination} onChange={setDestination} />
        <SwitchRow label="Send them an invitation" value={notify} onValueChange={setNotify} />
        <ButtonComponent title="Add person" disabled={!name.trim()} onPress={add} />
      </Card>
      <Card flush>
        {people.length === 0 ? <Empty message="Nobody has a role yet." /> : null}
        {people.map(p => {
          const id = String(p.id);
          const current = text(p.role, 'participant');
          const where: Destination = text(p.initialDestination ?? p.initial_destination, 'main') === 'backstage' ? 'backstage' : 'main';
          const link = text(p.joinUrl ?? p.join_url, '');
          return (
            <View key={id} style={layout.item}>
              <Text style={layout.itemTitle}>{text(p.name)}</Text>
              <Text style={styles.cardSubtitle}>
                {text(p.email, '')} · {current} · {where === 'backstage' ? 'Backstage' : 'Main stage'}
              </Text>
              {editing === id ? (
                <View>
                  <Choice label={`Role of ${text(p.name)}`} options={ROLE_OPTIONS} value={current} onChange={v => update(p, {role: v})} />
                  <Choice
                    label={`Destination of ${text(p.name)}`}
                    options={DESTINATIONS}
                    value={where}
                    onChange={v => update(p, {initial_destination: v})}
                  />
                </View>
              ) : null}
              <View style={layout.wrap}>
                <LinkButton title={editing === id ? 'Done' : 'Change'} onPress={() => setEditing(editing === id ? undefined : id)} />
                {link ? <LinkButton title="Share link" onPress={() => Share.share({message: link})} /> : null}
                <LinkButton title="Remove" danger onPress={() => remove(p)} />
              </View>
            </View>
          );
        })}
      </Card>
    </View>
  );
}
