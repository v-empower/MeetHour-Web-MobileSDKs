import React, {useCallback, useEffect, useState} from 'react';
import {View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {
  Badge,
  Card,
  CardTitle,
  Code,
  ConnectFirst,
  Empty,
  Field,
  LinkButton,
  Loading,
  Notice,
  Page,
  Row,
  Stats,
  first,
  objFrom,
  text,
  layout,
} from '../components/ui';
import {describeError, isPlanError, listFrom, run, useSession} from '../services/session';

const day = (d: Date) => d.toISOString().slice(0, 10);
const num = (v: unknown) => Number(v) || 0;

/** Analytics: date range, usage tiles, per-meeting analytics (v1.2 and v1.3) and feedback. */
export default function AnalyticsScreen() {
  const {connected} = useSession();
  const [from, setFrom] = useState(day(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(day(new Date()));
  const [stats, setStats] = useState<[string, unknown][]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<any[]>([]);
  const [planNotices, setPlanNotices] = useState<string[]>([]);
  const [detail, setDetail] = useState<{meetingId: string; v12: unknown; v13: unknown}>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    const plans: string[] = [];
    // Usage analytics and feedback need a higher plan: that is shown as a notice, not an error.
    const settle = async <T,>(call: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await call();
      } catch (e) {
        if (isPlanError(e)) {
          plans.push(describeError(e));
        } else {
          setError(describeError(e));
        }
        return undefined;
      }
    };
    const range = {from_date: from, to_date: to};
    const usage = await settle(() => run('analytics.usageAnalytics', range, c => c.analytics.usageAnalytics(range)));
    const u = objFrom(usage, ['usage', 'data']);
    setStats([
      ['Meetings', num(first(u, ['total_meetings', 'meetings', 'meetings_count'], 0))],
      ['Minutes', num(first(u, ['total_minutes', 'minutes', 'meeting_minutes'], 0))],
      ['Participants', num(first(u, ['total_participants', 'participants', 'participants_count'], 0))],
    ]);
    const page = {limit: 20, page: 1};
    const list = await settle(() => run('analytics.listAnalytics', page, c => c.analytics.listAnalytics(page)));
    setRows(listFrom(list, ['meeting_analytics', 'analytics', 'meetings']));
    const fb = {...range, ...page};
    const ratings = await settle(() => run('analytics.meetingFeedback', fb, c => c.analytics.meetingFeedback(fb)));
    setFeedback(listFrom(ratings, ['feedback', 'ratings']));
    setPlanNotices(plans);
    setLoading(false);
  }, [from, to]);

  useEffect(() => {
    if (connected) {
      load();
    }
    // Reloads only on connect; Apply reloads with a new range.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  const openMeeting = async (meetingId: string) => {
    const params = {meeting_id: meetingId};
    const safe = async (call: () => Promise<unknown>) => {
      try {
        return await call();
      } catch (e) {
        return {error: describeError(e)};
      }
    };
    const v12 = await safe(() => run('analytics.meetingAnalytics', params, c => c.analytics.meetingAnalytics(params)));
    const v13 = await safe(() => run('analytics.meetingAnalyticsV13', params, c => c.analytics.meetingAnalyticsV13(params)));
    setDetail({meetingId, v12, v13});
  };

  return (
    <Page
      title="Analytics"
      subtitle="How your meetings are used."
      sdkMethods={[
        'analytics.usageAnalytics',
        'analytics.listAnalytics',
        'analytics.meetingAnalytics',
        'analytics.meetingAnalyticsV13',
        'analytics.meetingFeedback',
      ]}
      onRefresh={connected ? load : undefined}>
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          {planNotices.map(message => (
            <Notice key={message} kind="warning" message={`Not in your plan: ${message} See plans at meethour.io/pricing.`} />
          ))}
          {error ? <Notice message={error} /> : null}
          <Card>
            <CardTitle>Date range</CardTitle>
            <View style={layout.row}>
              <View style={[layout.flex, layout.gap8]}>
                <Field label="From" value={from} onChangeText={setFrom} placeholder="2026-12-01" />
              </View>
              <View style={layout.flex}>
                <Field label="To" value={to} onChangeText={setTo} placeholder="2026-12-31" />
              </View>
            </View>
            <ButtonComponent title="Apply" variant="secondary" isLoading={loading} onPress={load} />
          </Card>
          {stats.length ? <Stats items={stats} /> : null}
          {detail ? (
            <Card>
              <View style={layout.row}>
                <View style={layout.flex}>
                  <CardTitle>Meeting {detail.meetingId}</CardTitle>
                </View>
                <LinkButton title="Close" onPress={() => setDetail(undefined)} />
              </View>
              <Badge label="meetingAnalytics (v1.2)" />
              <Code value={detail.v12} />
              <View style={layout.mt8}>
                <Badge label="meetingAnalyticsV13 (v1.3)" kind="violet" />
              </View>
              <Code value={detail.v13} />
            </Card>
          ) : null}
          <Card flush>
            <View style={layout.cardHead}>
              <CardTitle>Per meeting</CardTitle>
            </View>
            {loading && rows.length === 0 ? <Loading /> : null}
            {!loading && rows.length === 0 ? <Empty message="No meeting analytics yet." /> : null}
            {rows.map((x, i) => {
              const meetingId = text(x.meeting_id, '');
              return (
                <Row
                  key={`${meetingId}-${i}`}
                  title={text(first(x, ['topic', 'meeting_name'], meetingId))}
                  subtitle={`${text(first(x, ['meeting_date', 'start_time', 'date']))} · ${text(
                    first(x, ['participants', 'participants_count', 'total_participants']),
                  )} participants · ${text(first(x, ['duration', 'minutes']))}`}
                  onPress={meetingId ? () => openMeeting(meetingId) : undefined}
                />
              );
            })}
          </Card>
          <Card flush>
            <View style={layout.cardHead}>
              <CardTitle>Feedback</CardTitle>
            </View>
            {feedback.length === 0 ? <Empty message="No ratings in this period." /> : null}
            {feedback.map((f, i) => (
              <Row
                key={i}
                title={text(first(f, ['topic', 'meeting_id']))}
                subtitle={`${text(first(f, ['comment', 'comments']), 'No comment')} · ${text(first(f, ['name', 'participant', 'email']))}`}
                right={<Badge label={`★ ${text(f.rating)}`} kind="warning" />}
              />
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}
