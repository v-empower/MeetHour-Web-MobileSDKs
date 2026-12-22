import React, {useCallback, useEffect, useState} from 'react';
import {Linking, Text, View} from 'react-native';
import {Card, CardTitle, ConnectFirst, Empty, LinkButton, Loading, Notice, Page, Row, Tabs, confirm, text, layout} from '../components/ui';
import {describeError, listFrom, run, useSession} from '../services/session';
import styles from '../styles/styles';

const LISTS = ['meethour_recordings', 'dropbox_recordings', 'onedrive_recordings', 'custom_recordings', 'recordings'];
const STORAGES = ['MeetHour', 'Dropbox', 'OneDrive'];

function size(bytes: unknown) {
  const b = Number(bytes);
  return Number.isFinite(b) ? `${(b / (1024 * 1024)).toFixed(1)} MB` : '—';
}

/** Cloud recordings: list, play, delete, default storage. */
export default function RecordingsScreen() {
  const {connected} = useSession();
  const [recordings, setRecordings] = useState<any[]>([]);
  const [storage, setStorage] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const params = {limit: 50, page: 1};
      const response = await run('recordings.listRecordings', params, c => c.recordings.listRecordings(params));
      const all = LISTS.flatMap(key => listFrom(response, [key]));
      all.sort((a, b) => text(b.recording_date, '').localeCompare(text(a.recording_date, '')));
      setRecordings(all);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (connected) {
      load();
    }
  }, [connected, load]);

  const play = async (recording: any) => {
    const params = {recording_id: recording.recording_id};
    try {
      const response: any = await run('recordings.getRecording', params, c => c.recordings.getRecording(params));
      const details = response?.recording ?? recording;
      const link = [details.video_share_url, details.recording_path, details.download_url]
        .map(v => text(v, ''))
        .find(v => v.startsWith('http'));
      if (!link) {
        setInfo('This recording has no playable link yet.');
        return;
      }
      await Linking.openURL(link);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const remove = async (recording: any) => {
    const ok = await confirm(
      'Delete recording?',
      `Deletes ${text(recording.recording_name)} from ${text(recording.recording_type)}. This cannot be undone.`,
      'Delete',
    );
    if (!ok) {
      return;
    }
    const params = {recording_id: recording.recording_id};
    try {
      await run('recordings.deleteRecording', params, c => c.recordings.deleteRecording(params));
      load();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const saveStorage = async (i: number) => {
    const params = {default_recording_storage: STORAGES[i]};
    try {
      await run('storage.saveDefaultStorage', params, c => c.storage.saveDefaultStorage(params));
      setStorage(i);
      setInfo(`New recordings go to ${STORAGES[i]}.`);
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <Page
      title="Recordings"
      subtitle="Cloud recordings of your meetings."
      sdkMethods={['recordings.listRecordings', 'recordings.getRecording', 'recordings.deleteRecording', 'storage.saveDefaultStorage']}
      onRefresh={connected ? load : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          <Card>
            <CardTitle>Default storage</CardTitle>
            <Text style={styles.cardSubtitle}>Where new recordings are saved.</Text>
            <View style={layout.mt8}>
              <Tabs labels={STORAGES} selected={storage} onChange={saveStorage} />
            </View>
          </Card>
          {error ? <Notice message={error} /> : null}
          {info ? <Notice message={info} kind="info" /> : null}
          <Card flush>
            {loading && recordings.length === 0 ? <Loading /> : null}
            {!loading && recordings.length === 0 && !error ? <Empty message="No recordings yet." /> : null}
            {recordings.map(r => (
              <Row
                key={`${r.recording_type}-${r.recording_id}`}
                title={text(r.topic, text(r.recording_name))}
                subtitle={`${text(r.recording_date)} · ${text(r.duration).split('.')[0]} · ${size(r.recording_size)} · ${text(r.recording_type)}`}
                onPress={() => play(r)}
                right={<LinkButton title="Delete" danger onPress={() => remove(r)} />}
              />
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}
