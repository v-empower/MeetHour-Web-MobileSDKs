import React, {useMemo, useState} from 'react';
import {Text, View} from 'react-native';
import {ENDPOINTS, MeetHourApiError} from 'react-native-meet-hour-sdk';
import type {EndpointName, ModuleName} from 'react-native-meet-hour-sdk';
import ButtonComponent from '../components/ButtonComponent';
import {Badge, Card, CardTitle, Choice, Code, ConnectFirst, Field, Notice, Page, Row, layout} from '../components/ui';
import {describeError, run, useSession} from '../services/session';
import {config} from '../config';
import styles from '../styles/styles';

const NAMES = Object.keys(ENDPOINTS) as EndpointName[];
const MODULES = Array.from(new Set(NAMES.map(name => ENDPOINTS[name].module))) as ModuleName[];

/** These need the client secret, which stays on the token backend. */
const BACKEND_ONLY = new Set<string>(['login', 'refreshToken', 'forgotPassword']);

/** A JSON body with the endpoint's required fields, empty. */
export function sampleBody(name: EndpointName): string {
  return JSON.stringify(Object.fromEntries(ENDPOINTS[name].required.map(key => [key, ''])), null, 2);
}

/** The HTTP request the SDK sends for this call (the access token is masked). */
export function describeRequest(name: EndpointName, body: object) {
  const def = ENDPOINTS[name];
  const base = config.API_BASE_URL.replace(/\/+$/, '');
  const url = def.versioned ? `${base}/api/v1.2/${def.path}` : `${base}/${def.path}`;
  return {
    method: def.http,
    url: def.http === 'GET' && Object.keys(body).length ? `${url}?${new URLSearchParams(body as Record<string, string>)}` : url,
    headers: {
      Accept: 'application/json',
      ...(def.http === 'POST' ? {'Content-Type': 'application/json'} : {}),
      ...(def.auth ? {Authorization: 'Bearer •••'} : {}),
    },
    ...(def.http === 'POST' ? {body} : {}),
  };
}

type Result = {ok: boolean; status: number | string; request: unknown; response: unknown};

/** API Explorer: any of the SDK's endpoints, JSON params, the raw request and response. */
export default function ApiExplorerScreen() {
  const {connected} = useSession();
  const [module, setModule] = useState<ModuleName>('meetings');
  const [search, setSearch] = useState('');
  const [name, setName] = useState<EndpointName>('upcomingMeetings');
  const [body, setBody] = useState(sampleBody('upcomingMeetings'));
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const def = ENDPOINTS[name];

  const listed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return NAMES.filter(n => (q ? `${ENDPOINTS[n].module}.${n}`.toLowerCase().includes(q) : ENDPOINTS[n].module === module));
  }, [module, search]);

  const pick = (n: EndpointName) => {
    setName(n);
    setBody(sampleBody(n));
    setResult(undefined);
    setError(undefined);
  };

  const send = async () => {
    setError(undefined);
    let parsed: Record<string, unknown>;
    try {
      parsed = body.trim() ? JSON.parse(body) : {};
    } catch (e) {
      setError(`The body is not valid JSON: ${describeError(e)}`);
      return;
    }
    if (BACKEND_ONLY.has(name)) {
      setError(`${name} needs the client secret, so it runs on your token backend (POST {backend}/token), never in the app.`);
      return;
    }
    const request = describeRequest(name, parsed);
    setSending(true);
    try {
      const response = await run(`${def.module}.${name}`, parsed, c => c.call(name, parsed));
      setResult({ok: true, status: 200, request, response});
    } catch (e) {
      setResult({
        ok: false,
        status: e instanceof MeetHourApiError ? e.status || 'not sent' : 'error',
        request,
        response: e instanceof MeetHourApiError ? e.body ?? {message: e.message} : {message: describeError(e)},
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Page title="API Explorer" subtitle="Call any endpoint and see the raw request and response." icon="{}">
      {!connected ? (
        <ConnectFirst />
      ) : (
        <>
          <Card>
            <CardTitle>Endpoint</CardTitle>
            <Text style={styles.cardSubtitle}>{NAMES.length} endpoints from the SDK's own table (ENDPOINTS).</Text>
            <Field label="Search endpoints" value={search} onChangeText={setSearch} placeholder="e.g. webinar" />
            {search.trim() ? null : (
              <Choice
                label="Module"
                options={MODULES.map(m => ({value: m, label: m}))}
                value={module}
                onChange={setModule}
              />
            )}
          </Card>
          <Card flush>
            {listed.length === 0 ? <Notice kind="info" message="No endpoint matches." /> : null}
            {listed.map(n => (
              <Row
                key={n}
                title={`${ENDPOINTS[n].module}.${n}`}
                subtitle={`${ENDPOINTS[n].http} ${ENDPOINTS[n].path}`}
                onPress={() => pick(n)}
                right={n === name ? <Badge label="Selected" kind="success" /> : null}
              />
            ))}
          </Card>
          <Card>
            <CardTitle>{`${def.module}.${name}`}</CardTitle>
            <Text style={[styles.code, layout.mt8]}>
              {def.http} {def.versioned ? '/api/v1.2/' : '/'}
              {def.path}
            </Text>
            <Text style={styles.cardSubtitle}>
              {def.required.length ? `Required: ${def.required.join(', ')}` : 'No required fields.'}
            </Text>
            <Text style={styles.cardSubtitle}>
              {def.optional.length ? `Optional: ${def.optional.join(', ')}` : 'No optional fields.'}
            </Text>
            {(def as {pending?: string}).pending ? (
              <Notice kind="info" message={`Not on every server yet: ${(def as {pending?: string}).pending}`} />
            ) : null}
            <Field label="JSON body" value={body} onChangeText={setBody} multiline mono />
            {error ? <View style={layout.mt8}><Notice message={error} /></View> : null}
            <ButtonComponent title="Send" isLoading={sending} onPress={send} />
          </Card>
          {result ? (
            <Card>
              <View style={layout.row}>
                <View style={layout.flex}>
                  <CardTitle>Response</CardTitle>
                </View>
                <Badge label={String(result.status)} kind={result.ok ? 'success' : 'danger'} />
              </View>
              <Text style={styles.label}>Request</Text>
              <Code value={result.request} />
              <Text style={styles.label}>Response</Text>
              <Code value={result.response} />
            </Card>
          ) : null}
        </>
      )}
    </Page>
  );
}
