import React, {useCallback, useEffect, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {Badge, Card, CardTitle, Code, Empty, Loading, Notice, Page, layout} from '../components/ui';
import {describeError, testing, useSession} from '../services/session';
import {fetchWebhookEvents, webhookReceiverUrl} from '../services/tokenBackend';
import type {WebhookEvent} from '../services/tokenBackend';
import styles from '../styles/styles';

const signatureKind = (e: WebhookEvent) => (e.verified ? 'success' : e.signature === 'invalid' ? 'danger' : 'muted');

function EventRow({event}: {event: WebhookEvent}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={layout.item}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded: open}} onPress={() => setOpen(!open)}>
        <View style={layout.row}>
          <Text style={layout.itemTitle}>
            {open ? '▾' : '▸'} {event.type}
          </Text>
          <Badge label={event.signature} kind={signatureKind(event)} />
        </View>
        <Text style={styles.cardSubtitle}>
          {event.receivedAt}
          {event.id ? ` · ${event.id}` : ''}
        </Text>
      </Pressable>
      {open ? <Code value={event.payload} /> : null}
    </View>
  );
}

/**
 * Webhooks. A phone can't receive webhooks, so the token backend does (the Node.js example checks the X-Signature
 * header with the SDK's verifySignature / parseEvent) and serves what it got at GET {backend}/webhooks/events.
 */
export default function WebhooksScreen() {
  const {backendUrl} = useSession();
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const receiver = webhookReceiverUrl(backendUrl);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setEvents(await fetchWebhookEvents(backendUrl, testing.fetch));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, [backendUrl]);

  useEffect(() => {
    if (backendUrl) {
      load();
    }
  }, [backendUrl, load]);

  return (
    <Page
      title="Webhooks"
      subtitle="Events Meet Hour sends to this example."
      sdkMethods={['GET {backend}/webhooks/events']}
      onRefresh={backendUrl ? load : undefined}>
      <Card>
        <CardTitle>Receiver</CardTitle>
        <Text style={styles.cardSubtitle}>
          A phone can't receive webhooks, so your token backend does and checks the signature. Paste its URL in the
          Meet Hour portal under Developers › Webhook Setup:
        </Text>
        {receiver ? (
          <Text selectable accessibilityLabel="Webhook receiver URL" style={[styles.code, layout.mt8]}>
            {receiver}
          </Text>
        ) : (
          <Notice kind="info" message="Set the token backend URL on the Settings screen first." />
        )}
        <Text style={[styles.cardSubtitle, layout.mt8]}>
          The URL must be reachable from the internet (for a local backend, use a tunnel such as ngrok).
        </Text>
        <ButtonComponent title="Refresh" variant="secondary" isLoading={loading} disabled={!backendUrl} onPress={load} />
      </Card>
      {error ? <Notice message={error} /> : null}
      <Card flush>
        <View style={layout.cardHead}>
          <CardTitle>Last {events.length} events</CardTitle>
          <Text style={styles.cardSubtitle}>Newest first (the backend keeps up to 50).</Text>
        </View>
        {loading && events.length === 0 ? <Loading /> : null}
        {!loading && events.length === 0 ? (
          <Empty message="No events yet. Join or leave a meeting, or save a recording, to get one." />
        ) : null}
        {events.map((event, i) => (
          <EventRow key={`${event.id}-${i}`} event={event} />
        ))}
      </Card>
    </Page>
  );
}
