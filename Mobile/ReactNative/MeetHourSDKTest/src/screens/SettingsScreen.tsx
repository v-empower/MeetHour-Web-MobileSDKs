import React, {useEffect, useState} from 'react';
import {Text, TextInput} from 'react-native';
import ButtonComponent from '../components/ButtonComponent';
import {Card, CardTitle, KeyValue, Notice, Page} from '../components/ui';
import {config} from '../config';
import {connect, disconnect, saveBackendUrl, useSession} from '../services/session';
import styles from '../styles/styles';

/** Where the app gets its access token. */
export default function SettingsScreen() {
  const session = useSession();
  const [url, setUrl] = useState(session.backendUrl);

  useEffect(() => {
    if (!url && session.backendUrl) {
      setUrl(session.backendUrl);
    }
  }, [session.backendUrl, url]);

  const valid = /^https?:\/\/[^/\s]+/i.test(url.trim());

  return (
    <Page
      title="Settings"
      subtitle="Where this app gets its Meet Hour access token. Your credentials stay on your backend."
      sdkMethods={['account.getUserDetails']}>
      <Card>
        <CardTitle>Token backend</CardTitle>
        <Text style={styles.cardSubtitle}>
          The app calls POST &lt;backend&gt;/token for an access token. The backend keeps the client ID, client secret,
          email and password, for example the Node.js example (.env) at http://&lt;your computer&gt;:3000/api. On the
          Android emulator your computer is 10.0.2.2.
        </Text>
        <Text style={styles.label}>Token backend URL</Text>
        <TextInput
          accessibilityLabel="Token backend URL"
          style={styles.input}
          value={url}
          onChangeText={setUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="http://10.0.2.2:3000/api"
        />
        {!valid && url ? <Notice message="Enter a URL like https://example.com/api" /> : null}
        {session.connectError ? <Notice message={session.connectError} /> : null}
        <ButtonComponent
          title="Save & connect"
          isLoading={session.connecting}
          disabled={!valid}
          onPress={async () => {
            await saveBackendUrl(url);
            await connect();
          }}
        />
        {session.connected ? <ButtonComponent title="Disconnect" variant="ghost" onPress={disconnect} /> : null}
      </Card>
      <Card>
        <CardTitle>Build settings (src/config.ts)</CardTitle>
        <KeyValue
          rows={[
            ['API base URL', config.API_BASE_URL],
            ['Conference server', config.SERVER_URL],
          ]}
        />
      </Card>
    </Page>
  );
}
