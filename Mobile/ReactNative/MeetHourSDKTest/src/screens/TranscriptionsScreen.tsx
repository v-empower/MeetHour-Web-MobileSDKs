import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import {Card, CardTitle, ConnectFirst, Empty, LinkButton, Loading, Notice, Page, Row, Stats, first, objFrom, text, layout} from '../components/ui';
import {describeError, listFrom, run, useSession} from '../services/session';
import styles from '../styles/styles';

type Line = {who: string; at: string; text: string};

const transcriptionId = (t: any) => first(t, ['transcription_id', 'id'], '');

/** The transcript as lines (speaker, time, text), or one block of text. */
export function transcriptLines(response: any): Line[] {
  const t = objFrom(response, ['transcription', 'data']);
  const lines = listFrom(t, ['transcript', 'segments', 'lines']);
  if (lines.length) {
    return lines.map((x: any) => ({
      who: text(first(x, ['speaker', 'name', 'participant']), ''),
      at: text(first(x, ['time', 'start', 'timestamp']), ''),
      text: text(first(x, ['text', 'content']), ''),
    }));
  }
  return [{who: '', at: '', text: text(first(t, ['transcript', 'text', 'content']), 'No transcript text.')}];
}

/** Transcriptions: quota, list and a transcript viewer. */
export default function TranscriptionsScreen() {
  const {connected} = useSession();
  const [rows, setRows] = useState<any[]>([]);
  const [quota, setQuota] = useState<[string, unknown][]>([]);
  const [open, setOpen] = useState<{title: string; lines: Line[]}>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const q = objFrom(await run('recordings.getTranscriptionQuota', {}, c => c.recordings.getTranscriptionQuota()), ['quota', 'data']);
      setQuota([
        ['Used (min)', first(q, ['used_min', 'used_minutes', 'used'], 0)],
        ['Quota (min)', first(q, ['max_transcription_min', 'total_minutes', 'total'])],
        ['Left (min)', first(q, ['remaining_min', 'remaining_minutes', 'remaining'])],
      ]);
      const params = {limit: 20, page: 1};
      setRows(listFrom(await run('recordings.listTranscriptions', params, c => c.recordings.listTranscriptions(params)), ['transcriptions']));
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

  const view = async (t: any) => {
    const params = {transcription_id: Number(transcriptionId(t)) || transcriptionId(t)};
    try {
      const response = await run('recordings.viewTranscription', params, c => c.recordings.viewTranscription(params));
      setOpen({title: text(first(t, ['topic', 'meeting_name', 'meeting_id']), 'Transcript'), lines: transcriptLines(response)});
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <Page
      title="Transcriptions"
      subtitle="Meeting transcripts and your transcription quota."
      sdkMethods={['recordings.getTranscriptionQuota', 'recordings.listTranscriptions', 'recordings.viewTranscription']}
      onRefresh={connected ? load : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          {error ? <Notice message={error} /> : null}
          {quota.length ? <Stats items={quota} /> : null}
          {open ? (
            <Card>
              <View style={layout.row}>
                <View style={layout.flex}>
                  <CardTitle>{open.title}</CardTitle>
                </View>
                <LinkButton title="Close" onPress={() => setOpen(undefined)} />
              </View>
              {open.lines.map((line, i) => (
                <Text key={i} selectable style={[styles.cardSubtitle, layout.mt8]}>
                  {line.at ? `${line.at}  ` : ''}
                  {line.who ? <Text style={layout.strong}>{line.who}: </Text> : null}
                  {line.text}
                </Text>
              ))}
            </Card>
          ) : null}
          <Card flush>
            {loading && rows.length === 0 ? <Loading /> : null}
            {!loading && rows.length === 0 ? <Empty message="No transcripts yet. Turn on transcription in a meeting." /> : null}
            {rows.map((t, i) => (
              <Row
                key={String(transcriptionId(t) || i)}
                title={text(first(t, ['topic', 'meeting_name', 'meeting_id']))}
                subtitle={`${text(first(t, ['created_at', 'date']))}${t.language ? ` · ${t.language}` : ''}`}
                onPress={() => view(t)}
                right={<LinkButton title="View" onPress={() => view(t)} />}
              />
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}
