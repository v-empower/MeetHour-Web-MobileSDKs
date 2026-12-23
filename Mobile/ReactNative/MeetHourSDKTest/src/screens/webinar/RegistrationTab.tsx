import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import ButtonComponent from '../../components/ButtonComponent';
import {Card, CardTitle, Choice, Field, LinkButton, Loading, Notice, Row, SwitchRow, text, layout} from '../../components/ui';
import {describeError, run} from '../../services/session';
import {pickFile} from '../../services/files';
import type {PickedFile} from '../../services/files';
import styles from '../../styles/styles';
import {formatMinor, useTabState} from './common';

const FIELD_NAMES: [string, string][] = [
  ['phone', 'Phone'],
  ['org', 'Organisation'],
  ['job_title', 'Job title'],
  ['country', 'Country'],
];
const FIELD_SETTINGS = ['off', 'optional', 'required'].map(v => ({value: v, label: v}));
const REMINDERS: [number, string][] = [
  [1440, '1 day before'],
  [60, '1 hour before'],
  [15, '15 minutes before'],
];
const QUESTION_TYPES = ['text', 'textarea', 'number', 'select', 'checkbox'].map(v => ({value: v, label: v}));
export const REGISTRATION_MODES = [
  {value: 'none', label: 'No registration'},
  {value: 'page', label: 'Meet Hour landing page'},
  {value: 'external', label: 'My own page'},
];

type Question = {label: string; type: string; required: boolean; options?: string[]};

/** Registration: how people sign up, the form, the landing page, price and reminders; saved with updateRegistration. */
export default function RegistrationTab({room}: {room: string}) {
  const {loading, error, setError, info, setInfo, guard} = useTabState();
  const [mode, setMode] = useState('none');
  const [open, setOpen] = useState(true);
  const [externalUrl, setExternalUrl] = useState('');
  const [capacity, setCapacity] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [highlights, setHighlights] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({phone: 'off', org: 'off', job_title: 'off', country: 'off'});
  const [questions, setQuestions] = useState<Question[]>([]);
  const [question, setQuestion] = useState<Question & {optionsText: string}>({label: '', type: 'text', required: false, optionsText: ''});
  const [showSpeakers, setShowSpeakers] = useState(true);
  const [showHost, setShowHost] = useState(true);
  const [showSeatsLeft, setShowSeatsLeft] = useState(false);
  const [free, setFree] = useState(true);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('usd');
  const [reminders, setReminders] = useState<number[]>([]);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [banner, setBanner] = useState<PickedFile | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const fill = useCallback((reg: any) => {
    setMode(['none', 'page', 'external'].includes(reg?.mode) ? reg.mode : 'none');
    setOpen(reg?.open !== false && reg?.open !== 0);
    setExternalUrl(text(reg?.external_url, ''));
    setCapacity(text(reg?.capacity, ''));
    setClosesAt(text(reg?.closes_at, ''));
    setHighlights((Array.isArray(reg?.highlights) ? reg.highlights : []).join('\n'));
    setFields(previous => ({...previous, ...(reg?.fields && typeof reg.fields === 'object' ? reg.fields : {})}));
    setQuestions(Array.isArray(reg?.questions) ? reg.questions : []);
    setShowSpeakers(reg?.show_speakers !== false);
    setShowHost(reg?.show_host !== false);
    setShowSeatsLeft(reg?.show_seats_left === true);
    const price = reg?.price;
    setFree(!price || typeof price !== 'object');
    if (price && typeof price === 'object') {
      // The API returns the amount in minor units (cents); the form uses major units.
      setAmount(formatMinor(price.amount, price.currency, false));
      setCurrency(text(price.currency, 'usd'));
    }
    setReminders((Array.isArray(reg?.reminders) ? reg.reminders : []).map(Number));
    setBannerUrl(reg?.banner_url ?? null);
  }, []);

  useEffect(() => {
    guard(async () => {
      const params = {room};
      const response: any = await run('webinars.viewRegistration', params, c => c.webinars.viewRegistration(params));
      fill(response?.registration ?? {});
    });
  }, [fill, guard, room]);

  const pickBanner = async () => {
    try {
      const file = await pickFile('image');
      if (file) {
        setBanner(file);
        setRemoveBanner(false);
      }
    } catch (e) {
      setError(describeError(e));
    }
  };

  /** Uploads a photo or video for the landing page (speakers, host, hero) and shows its URL. */
  const uploadMedia = async () => {
    try {
      const file = await pickFile('media');
      if (!file) {
        return;
      }
      const kind: 'video' | 'photo' = /^video\//.test(file.type ?? '') || /\.(mp4|webm|mov|m4v)$/i.test(file.name) ? 'video' : 'photo';
      const params = {room, kind, file};
      const response: any = await run('webinars.uploadRegistrationMedia', {...params, file: file.name}, c =>
        c.webinars.uploadRegistrationMedia(params),
      );
      setMediaUrls(previous => [...previous, text(response?.url, '')]);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const addQuestion = () => {
    if (!question.label.trim()) {
      return;
    }
    const options = question.optionsText.split(',').map(o => o.trim()).filter(Boolean);
    setQuestions(previous => [
      ...previous,
      {label: question.label.trim(), type: question.type, required: question.required, ...(question.type === 'select' ? {options} : {})},
    ]);
    setQuestion({label: '', type: 'text', required: false, optionsText: ''});
  };

  const save = async () => {
    setSaving(true);
    setError(undefined);
    setInfo(undefined);
    const params: Record<string, unknown> = {
      room,
      mode,
      open,
      ...(mode === 'external' ? {external_url: externalUrl.trim()} : {}),
      ...(capacity.trim() && Number(capacity) ? {capacity: Number(capacity)} : {}),
      ...(closesAt.trim() ? {closes_at: closesAt.trim()} : {}),
      fields,
      questions,
      highlights: highlights.split('\n').map(l => l.trim()).filter(Boolean),
      show_speakers: showSpeakers,
      show_host: showHost,
      show_seats_left: showSeatsLeft,
      // Price in major units (e.g. 19.99); null makes the webinar free.
      price: free ? null : {amount: Number(amount) || 0, currency: currency.trim()},
      reminders: [...reminders].sort((a, b) => a - b),
      ...(removeBanner ? {remove_banner: true} : {}),
      // A chosen file makes the SDK send the request as multipart/form-data.
      ...(banner ? {banner} : {}),
    };
    try {
      const response: any = await run(
        'webinars.updateRegistration',
        banner ? {...params, banner: banner.name} : params,
        c => c.webinars.updateRegistration(params),
      );
      fill(response?.registration ?? {});
      setBanner(null);
      setRemoveBanner(false);
      setInfo(text(response?.message, 'Registration saved.'));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Loading />;
  }

  const bannerState = banner
    ? `New banner: ${banner.name}`
    : removeBanner
      ? 'Banner will be removed'
      : bannerUrl
        ? 'Banner set'
        : 'No banner';

  return (
    <View>
      {error ? <Notice message={error} /> : null}
      {info ? <Notice kind="success" message={info} /> : null}
      <Card>
        <CardTitle>How people register</CardTitle>
        <Choice label="Registration" options={REGISTRATION_MODES} value={mode} onChange={setMode} />
        <SwitchRow label="Registration open" value={open} onValueChange={setOpen} />
        {mode === 'external' ? (
          <Field label="External registration URL" value={externalUrl} onChangeText={setExternalUrl} keyboardType="url" />
        ) : null}
        <Field label="Capacity (seats)" placeholder="Empty for no limit" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
        <Field label="Registration closes at" placeholder="2027-01-10 18:00" value={closesAt} onChangeText={setClosesAt} />
      </Card>
      <Card>
        <CardTitle>Form</CardTitle>
        {FIELD_NAMES.map(([key, label]) => (
          <Choice
            key={key}
            label={label}
            options={FIELD_SETTINGS}
            value={fields[key] ?? 'off'}
            onChange={v => setFields(previous => ({...previous, [key]: v}))}
          />
        ))}
        <Text style={styles.label}>Your questions</Text>
        {questions.length === 0 ? <Text style={styles.cardSubtitle}>No questions.</Text> : null}
        {questions.map((q, i) => (
          <Row
            key={`${q.label}-${i}`}
            title={text(q.label)}
            subtitle={`${q.type}${q.required ? ' · required' : ''}`}
            right={<LinkButton title="Remove" danger onPress={() => setQuestions(previous => previous.filter((_, j) => j !== i))} />}
          />
        ))}
        <Field label="New question" value={question.label} onChangeText={v => setQuestion({...question, label: v})} />
        <Choice label="Answer type" options={QUESTION_TYPES} value={question.type} onChange={v => setQuestion({...question, type: v})} />
        {question.type === 'select' ? (
          <Field label="Options, comma-separated" value={question.optionsText} onChangeText={v => setQuestion({...question, optionsText: v})} />
        ) : null}
        <SwitchRow label="Required" value={question.required} onValueChange={v => setQuestion({...question, required: v})} />
        <ButtonComponent title="Add question" variant="secondary" disabled={!question.label.trim()} onPress={addQuestion} />
      </Card>
      <Card>
        <CardTitle>Landing page</CardTitle>
        <Field label="What you will learn (one per line)" value={highlights} onChangeText={setHighlights} multiline />
        <SwitchRow label="Show speakers" value={showSpeakers} onValueChange={setShowSpeakers} />
        <SwitchRow label="Show host" value={showHost} onValueChange={setShowHost} />
        <SwitchRow label="Show seats left" value={showSeatsLeft} onValueChange={setShowSeatsLeft} />
        <View style={[layout.row, layout.mt8]}>
          <Text style={[styles.cardSubtitle, layout.flex]}>{bannerState}</Text>
          <LinkButton title="Upload banner" onPress={pickBanner} />
          {bannerUrl && !removeBanner ? (
            <LinkButton
              title="Remove"
              danger
              onPress={() => {
                setRemoveBanner(true);
                setBanner(null);
              }}
            />
          ) : null}
        </View>
        <View style={[layout.row, layout.mt8]}>
          <Text style={[styles.cardSubtitle, layout.flex]}>Photos and videos for speakers, host and the hero section</Text>
          <LinkButton title="Upload media" onPress={uploadMedia} />
        </View>
        {mediaUrls.map(url => (
          <Text key={url} selectable style={[styles.code, layout.mt8]}>
            {url}
          </Text>
        ))}
      </Card>
      <Card>
        <CardTitle>Price and reminders</CardTitle>
        <SwitchRow label="Free" value={free} onValueChange={setFree} />
        {!free ? (
          <View style={layout.row}>
            <View style={[layout.flex, layout.gap8]}>
              <Field label="Price" placeholder="19.99" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            </View>
            <View style={layout.flex}>
              <Field label="Currency" placeholder="usd" value={currency} onChangeText={setCurrency} />
            </View>
          </View>
        ) : null}
        <Text style={styles.label}>E-mail reminders</Text>
        {REMINDERS.map(([minutes, label]) => (
          <SwitchRow
            key={minutes}
            label={label}
            value={reminders.includes(minutes)}
            onValueChange={on => setReminders(previous => (on ? [...previous, minutes] : previous.filter(m => m !== minutes)))}
          />
        ))}
      </Card>
      <ButtonComponent title="Save registration" isLoading={saving} onPress={save} />
    </View>
  );
}
