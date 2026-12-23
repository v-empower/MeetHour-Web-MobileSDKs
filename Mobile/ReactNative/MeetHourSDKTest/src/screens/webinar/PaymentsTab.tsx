import React, {useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import {Badge, Card, Empty, Loading, Notice, Row, text, layout} from '../../components/ui';
import {listFrom, run} from '../../services/session';
import styles from '../../styles/styles';
import {formatMinor, useTabState} from './common';

const statusKind = (status: string) => {
  const s = status.toLowerCase();
  if (s.includes('refund')) {
    return 'warning';
  }
  return ['paid', 'succeeded', 'completed'].includes(s) ? 'success' : 'muted';
};

/** Payments for a paid webinar: name, e-mail, amount (minor units, formatted), gateway, status, paid at. */
export default function PaymentsTab({room}: {room: string}) {
  const {loading, error, guard} = useTabState();
  const [payments, setPayments] = useState<any[]>([]);

  useEffect(() => {
    guard(async () => {
      const params = {room};
      setPayments(listFrom(await run('webinars.listWebinarPayments', params, c => c.webinars.listWebinarPayments(params)), ['payments']));
    });
  }, [guard, room]);

  return (
    <View>
      {error ? <Notice message={error} /> : null}
      <Card flush>
        {loading ? <Loading /> : null}
        {!loading && payments.length === 0 && !error ? (
          <Empty message="No payments. The webinar is free, or nobody has paid yet." />
        ) : null}
        {payments.map((p, i) => (
          <Row
            key={String(p.id ?? i)}
            title={text(p.name, text(p.email))}
            subtitle={`${text(p.email)} · ${text(p.gateway)} · ${text(p.paid_at)}`}
            right={
              <View style={layout.alignEnd}>
                <Text style={[styles.inputText, layout.strong]}>{formatMinor(p.amount, p.currency)}</Text>
                <Badge label={text(p.status)} kind={statusKind(text(p.status, ''))} />
              </View>
            }
          />
        ))}
      </Card>
    </View>
  );
}
