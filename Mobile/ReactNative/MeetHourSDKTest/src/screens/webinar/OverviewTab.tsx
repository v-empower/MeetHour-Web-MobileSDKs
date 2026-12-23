import React, {useCallback, useEffect, useState} from 'react';
import {Share, Text, View} from 'react-native';
import ButtonComponent from '../../components/ButtonComponent';
import {Card, CardTitle, KeyValue, LinkButton, Loading, Notice, confirm, text, layout} from '../../components/ui';
import {describeError, requestJoin, run} from '../../services/session';
import styles from '../../styles/styles';
import {WEBINAR_ROLES, useTabState, webinarWhen} from './common';

/** Overview: details, role links (with share) and joining with a role token. */
export default function OverviewTab({room, onClose}: {room: string; onClose: () => void}) {
  const {loading, error, setError, guard} = useTabState();
  const [webinar, setWebinar] = useState<any>();
  const [tokens, setTokens] = useState<Record<string, any>>({});

  const load = useCallback(
    () =>
      guard(async () => {
        const params = {room};
        setWebinar(await run('webinars.viewWebinar', params, c => c.webinars.viewWebinar(params)));
      }),
    [guard, room],
  );

  useEffect(() => {
    load();
  }, [load]);

  const getToken = async (role: string) => {
    const params = {room, role, name: role === 'visitor' ? 'Audience' : `Example ${role}`};
    try {
      const response = await run('webinars.webinarToken', params, c => c.webinars.webinarToken(params));
      setTokens(previous => ({...previous, [role]: response}));
    } catch (e) {
      setError(describeError(e));
    }
  };

  const linkOf = (role: string) => text(tokens[role]?.joinURL ?? tokens[role]?.joinUrl, '');

  const joinAs = (role: string) => {
    const pcode = /[?&]pcode=([^&]+)/.exec(linkOf(role))?.[1];
    onClose();
    requestJoin({meetingId: room, token: tokens[role]?.jwt, pcode, label: `Webinar · ${role}`});
  };

  const remove = async () => {
    if (!(await confirm('Remove webinar?', `Turns ${room} back into a normal meeting. The meeting itself stays.`, 'Remove'))) {
      return;
    }
    const params = {room};
    try {
      await run('webinars.deleteWebinar', params, c => c.webinars.deleteWebinar(params));
      onClose();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const schedule = webinar?.schedule ?? webinar ?? {};
  return (
    <View>
      {loading && !webinar ? <Loading /> : null}
      {error ? <Notice message={error} /> : null}
      <Card>
        <CardTitle>Details</CardTitle>
        <KeyValue
          rows={[
            ['Room', room],
            ['Starts', webinarWhen(schedule.startAt)],
            ['Ends', webinarWhen(schedule.endAt)],
            ['Time zone', schedule.timezone],
          ]}
        />
        <ButtonComponent title="Remove webinar" variant="danger" onPress={remove} />
      </Card>
      <Card>
        <CardTitle>Role links</CardTitle>
        <Text style={styles.cardSubtitle}>Each link carries a join token for one role. Treat it like a password.</Text>
        {WEBINAR_ROLES.map(role => (
          <View key={role} style={layout.rowPadded}>
            <Text style={layout.roleLabel}>{role}</Text>
            {tokens[role] ? (
              <View style={layout.wrap}>
                <LinkButton title="Share link" onPress={() => Share.share({message: linkOf(role)})} />
                <LinkButton title={`Join as ${role}`} onPress={() => joinAs(role)} />
              </View>
            ) : (
              <LinkButton title="Get link" onPress={() => getToken(role)} />
            )}
          </View>
        ))}
      </Card>
    </View>
  );
}
