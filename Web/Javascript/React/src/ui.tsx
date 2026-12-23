// Shared building blocks: page frame, data loading, actions, and the kit's components as React.
import { type FormEvent, type ReactNode, createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';

import { getCalls, session, subscribe } from './backend';
import { formValues } from './util';

declare global {
  interface Window {
    MH: { toast(m: string, kind?: string): void; confirm(m: string): Promise<boolean>; busy(b: Element | null, on: boolean): void; setTheme(theme: string): void };
  }
}

export interface ApiError { message: string; errors?: Record<string, string[] | string>; status?: number; body?: unknown; info?: boolean }

export function toError(e: unknown): ApiError {
  const err = e as ApiError;
  return { message: err?.message || String(e), errors: err?.errors || {}, status: err?.status, body: err?.body, info: err?.info };
}

export function useSession() {
  useSyncExternalStore(subscribe, () => session.version);
  return session;
}

export function useCalls() {
  return useSyncExternalStore(subscribe, getCalls);
}

export function useRoute() {
  const read = () => {
    const h = (window.location.hash || '#/home').replace(/^#\/?/, '');
    const [name, query = ''] = h.split('?');
    return { name: name || 'home', params: Object.fromEntries(new URLSearchParams(query)) as Record<string, string>, hash: window.location.hash };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

// Loads a page's data; reruns when deps change or reload() is called.
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: ApiError | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState(s => ({ ...s, loading: true }));
    fn().then(data => live && setState({ data, error: null, loading: false }), e => live && setState({ data: null, error: toError(e), loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: useCallback(() => setTick(t => t + 1), []) };
}

// Runs a page action: shows a toast on success, the API's message (and field errors) on failure.
export function useAction(after?: () => void) {
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState('');
  const [info, setInfo] = useState('');
  const run = useCallback(async (fn: () => Promise<unknown>, done?: string) => {
    setError(null);
    setNotice('');
    setInfo('');
    try {
      await fn();
      if (done) {
        setNotice(done);
        window.MH.toast(done, 'success');
      }
      after?.();
      return true;
    } catch (e) {
      // A feature not deployed on this API yet (People before portal PR #1581): a notice, not an error.
      if ((e as ApiError)?.info) setInfo((e as ApiError).message);
      else setError(toError(e));
      return false;
    }
  }, [after]);
  return { run, error, notice, info, setError };
}

// <form> that collects its values, asks first when `confirm` is set, and calls onValues.
export function Form(props: { confirm?: string; className?: string; style?: React.CSSProperties; onValues: (v: Record<string, any>) => unknown; children: ReactNode; id?: string }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = formValues(form, (e.nativeEvent as SubmitEvent).submitter);
    if (props.confirm && !(await window.MH.confirm(props.confirm))) return;
    await props.onValues(values);
  }
  return <form id={props.id} className={props.className} style={props.style} onSubmit={submit}>{props.children}</form>;
}

// The current page's kit icon (mh-ico-<name>), set by App from the sidebar entry.
export const PageIcon = createContext('home');

export function Page(props: {
  title: string; subtitle: string; methods: string[]; headerLink?: [string, string, string?]; needsConnection?: boolean;
  errors?: (ApiError | null | undefined)[]; notice?: string; infos?: string[]; children: ReactNode;
}) {
  const s = useSession();
  const icon = useContext(PageIcon);
  const error = (props.errors || []).find(Boolean);
  useEffect(() => { document.title = `${props.title} · Meet Hour · React`; }, [props.title]);
  return (
    <>
      <div className="mh-page-header">
        <div className="mh-page-title">
          <span className="mh-icon-chip"><i className={`mh-ico mh-ico-${icon}`} aria-hidden="true" /></span>
          <div><h1>{props.title}</h1><p>{props.subtitle}</p></div>
        </div>
        {props.headerLink && (
          <div className="mh-btn-group">
            <a className="mh-btn" href={props.headerLink[0]}>{props.headerLink[2] && <i className={`mh-ico mh-ico-${props.headerLink[2]}`} aria-hidden="true" />}{props.headerLink[1]}</a>
          </div>
        )}
      </div>
      {props.notice && <div className="mh-alert mh-alert-success" role="status">{props.notice}</div>}
      {(props.infos || []).filter(Boolean).map(m => <div key={m} className="mh-alert mh-alert-info" role="status">{m}</div>)}
      {props.needsConnection !== false && !s.token && (
        <div className="mh-alert mh-alert-warning" role="status">
          <strong>Not connected</strong>{s.error || 'Connect through the Node.js backend to load data on this page.'} <a href="#/settings">Open Settings</a>
        </div>
      )}
      {error && <div className="mh-alert mh-alert-danger" role="alert"><strong>Meet Hour answered with an error</strong>{error.message}</div>}
      {props.children}
      <ApiCalls methods={props.methods} />
    </>
  );
}

function ApiCalls({ methods }: { methods: string[] }) {
  const calls = useCalls();
  return (
    <details className="mh-card">
      <summary><strong>API calls on this page</strong></summary>
      <p className="mh-muted mh-mt">SDK methods: {methods.map((m, i) => <span key={m}><code>{m}</code>{i < methods.length - 1 ? ', ' : ''}</span>)}</p>
      {!calls.length && <p className="mh-muted">No request was sent to Meet Hour for this view.</p>}
      {calls.map((c, i) => (
        <div key={i}>
          <p className="mh-mt">
            <span className={`mh-badge ${c.status >= 400 || c.status === 0 ? 'mh-badge-danger' : 'mh-badge-success'}`}>{c.status || 'no answer'}</span>{' '}
            <code>{c.method} {c.url}</code>
          </p>
          <pre className="mh-code">{JSON.stringify({ request: c.body, response: c.response }, null, 2)}</pre>
        </div>
      ))}
    </details>
  );
}

export const Empty = ({ heading, text }: { heading: string; text?: string }) => (
  <div className="mh-empty"><h3>{heading}</h3>{text && <p>{text}</p>}</div>
);

export const NotConnected = ({ what }: { what: string }) => (
  <Empty heading={`Connect to see ${what}`} text="Start the Node.js example with credentials in its .env, then press Connect in Settings." />
);

export const Loading = () => <div className="mh-card"><span className="mh-spinner" aria-hidden="true" /> Loading…</div>;

export const Copy = ({ value }: { value: string }) => (
  <> <button type="button" className="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy={value}>Copy</button></>
);

export const Kv = ({ rows }: { rows: [string, ReactNode, string?][] }) => (
  <dl className="mh-kv">{rows.map(([k, v, cls]) => <Row key={k} k={k} v={v} cls={cls} />)}</dl>
);
const Row = ({ k, v, cls }: { k: string; v: ReactNode; cls?: string }) => (<><dt>{k}</dt><dd className={cls}>{v === '' || v === null || v === undefined ? '—' : v}</dd></>);

export const Stats = ({ items }: { items: [string, ReactNode][] }) => (
  <div className="mh-grid mh-grid-3 mh-mb">
    {items.map(([label, value]) => <div key={label} className="mh-card mh-stat"><span className="mh-stat-label">{label}</span><span className="mh-stat-value">{value}</span></div>)}
  </div>
);

export const Tabs = ({ items, current }: { items: [string, string, string][]; current: string }) => (
  <div className="mh-tabs" role="tablist" aria-label="Lists">
    {items.map(([key, label, href]) => <a key={key} role="tab" href={href} aria-selected={key === current ? 'true' : 'false'}>{label}</a>)}
  </div>
);

export function Pager({ base, page, total }: { base: string; page: number; total: number }) {
  const sep = base.includes('?') ? '&' : '?';
  return (
    <div className="mh-pagination"><span>Page {page} of {total}</span>
      <span className="mh-btn-group">
        {page > 1 ? <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`${base}${sep}page=${page - 1}`}>Previous</a> : <button className="mh-btn mh-btn-sm mh-btn-secondary" disabled>Previous</button>}
        {page < total ? <a className="mh-btn mh-btn-sm mh-btn-secondary" href={`${base}${sep}page=${page + 1}`}>Next</a> : <button className="mh-btn mh-btn-sm mh-btn-secondary" disabled>Next</button>}
      </span>
    </div>
  );
}

export function fieldError(err: ApiError | null, key: string) {
  const e = err?.errors?.[key];
  return e ? [].concat(e as any).join(' ') : '';
}

// Settles a promise into { data } / { error } so one failing call does not hide the others.
export function settled<T>(p: Promise<T>): Promise<{ data?: T; error?: ApiError }> {
  return p.then(data => ({ data }), e => ({ error: toError(e) }));
}
