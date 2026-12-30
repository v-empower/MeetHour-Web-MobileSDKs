// Shared building blocks: the page frame (header, alerts, API calls panel), empty states, and a base class
// that loads a page's data and runs its actions.
import { Component, DestroyRef, Directive, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { Backend, calls } from './backend.service';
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

// The current page's kit icon (mh-ico-<name>), set by App from the sidebar entry.
export const pageIcon = signal('home');

export function settled<T>(p: Promise<T>): Promise<{ data?: T; error?: ApiError }> {
  return p.then(data => ({ data }), e => ({ error: toError(e) }));
}

@Component({
  selector: 'mh-page',
  template: `
    <div class="mh-page-header">
      <div class="mh-page-title">
        <span class="mh-icon-chip"><i [class]="'mh-ico mh-ico-' + icon()" aria-hidden="true"></i></span>
        <div><h1>{{ title() }}</h1><p>{{ subtitle() }}</p></div>
      </div>
      @if (headerLink(); as l) {
        <div class="mh-btn-group"><a class="mh-btn" [href]="l[0]">@if (l[2]) {<i [class]="'mh-ico mh-ico-' + l[2]" aria-hidden="true"></i>}{{ l[1] }}</a></div>
      }
    </div>
    @if (notice()) { <div class="mh-alert mh-alert-success" role="status">{{ notice() }}</div> }
    @for (m of infos(); track m) { @if (m) { <div class="mh-alert mh-alert-info" role="status">{{ m }}</div> } }
    @if (needsConnection() && !backend.token()) {
      <div class="mh-alert mh-alert-warning" role="status"><strong>Not connected</strong>{{ backend.error() || 'Connect through the Node.js backend to load data on this page.' }} <a href="#/settings">Open Settings</a></div>
    }
    @if (error(); as e) { <div class="mh-alert mh-alert-danger" role="alert"><strong>Meet Hour answered with an error</strong>{{ e.message }}</div> }
    <ng-content />
    <details class="mh-card">
      <summary><strong>API calls on this page</strong></summary>
      <p class="mh-muted mh-mt">SDK methods: @for (m of methods(); track m; let last = $last) {<code>{{ m }}</code>@if (!last) {, }}</p>
      @if (!calls().length) { <p class="mh-muted">No request was sent to Meet Hour for this view.</p> }
      @for (c of calls(); track $index) {
        <p class="mh-mt"><span class="mh-badge" [class.mh-badge-danger]="c.status >= 400 || c.status === 0" [class.mh-badge-success]="c.status > 0 && c.status < 400">{{ c.status || 'no answer' }}</span> <code>{{ c.method }} {{ c.url }}</code></p>
        <pre class="mh-code">{{ json({ request: c.body, response: c.response }) }}</pre>
      }
    </details>
  `
})
export class PageFrame {
  readonly backend = inject(Backend);
  readonly calls = calls;
  readonly icon = pageIcon;
  title = input.required<string>();
  subtitle = input.required<string>();
  methods = input<string[]>([]);
  headerLink = input<[string, string, string?] | null>(null);
  needsConnection = input(true);
  error = input<ApiError | null | undefined>(null);
  notice = input('');
  infos = input<string[]>([]);
  json = (v: unknown) => JSON.stringify(v, null, 2);
  constructor() {
    effect(() => { document.title = `${this.title()} · Meet Hour · Angular`; });
  }
}

@Component({
  selector: 'mh-empty',
  template: `<div class="mh-empty"><h3>{{ heading() }}</h3>@if (text()) {<p>{{ text() }}</p>}</div>`
})
export class Empty {
  heading = input.required<string>();
  text = input('');
}

@Component({
  selector: 'mh-not-connected',
  template: `<div class="mh-empty"><h3>Connect to see {{ what() }}</h3><p>Start the Node.js example with credentials in its .env, then press Connect in Settings.</p></div>`
})
export class NotConnected {
  what = input.required<string>();
}

@Component({
  selector: 'mh-pager',
  template: `
    <div class="mh-pagination"><span>Page {{ page() }} of {{ total() }}</span>
      <span class="mh-btn-group">
        @if (page() > 1) { <a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="link(page() - 1)">Previous</a> } @else { <button class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Previous</button> }
        @if (page() < total()) { <a class="mh-btn mh-btn-sm mh-btn-secondary" [href]="link(page() + 1)">Next</a> } @else { <button class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Next</button> }
      </span>
    </div>`
})
export class Pager {
  base = input.required<string>();
  page = input(1);
  total = input(1);
  link(p: number) { return `${this.base()}${this.base().includes('?') ? '&' : '?'}page=${p}`; }
}

export const SHARED = [PageFrame, Empty, NotConnected, Pager];

/**
 * Base for every page: `params` are the hash query parameters, `fetch()` loads the page,
 * `run()` performs an action (asks first when given a confirm message) and reloads.
 */
@Directive()
export abstract class PageBase<T = any> {
  readonly backend = inject(Backend);
  readonly api = this.backend.api;
  readonly data = signal<T | null>(null);
  readonly error = signal<ApiError | null>(null);
  readonly notice = signal('');
  readonly info = signal('');
  readonly loading = signal(true);
  params: Record<string, string> = {};

  constructor() {
    const route = inject(ActivatedRoute);
    const sub = route.queryParams.subscribe(p => {
      this.params = { ...p };
      calls.set([]);
      this.notice.set('');
      this.error.set(null);
      // Deferred: subclass fields are not initialised yet while this constructor runs.
      queueMicrotask(() => this.load());
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
    // Reload when the connection changes (the token arrives after the first render).
    let first = true;
    effect(() => {
      this.backend.token();
      if (first) { first = false; return; }
      this.load();
    });
  }

  abstract fetch(): Promise<T>;

  async load() {
    this.loading.set(true);
    try {
      this.data.set(await this.fetch());
    } catch (e) {
      this.error.set(toError(e));
    } finally {
      this.loading.set(false);
    }
  }

  /** Runs an action. Returns true when it worked. */
  async run(fn: () => Promise<unknown>, done?: string, opts: { confirm?: string; reload?: boolean } = {}) {
    if (opts.confirm && !(await window.MH.confirm(opts.confirm))) return false;
    this.error.set(null);
    this.notice.set('');
    this.info.set('');
    try {
      await fn();
      if (done) {
        this.notice.set(done);
        window.MH.toast(done, 'success');
      }
      if (opts.reload !== false) await this.load();
      return true;
    } catch (e) {
      // A feature not deployed on this API yet (People before portal PR #1581): a notice, not an error.
      if ((e as ApiError)?.info) this.info.set((e as ApiError).message);
      else this.error.set(toError(e));
      return false;
    }
  }

  /** Reads a submitted form into an object (repeated names become arrays). */
  values(e: Event): Record<string, any> {
    e.preventDefault();
    return formValues(e.target as HTMLFormElement, (e as SubmitEvent).submitter);
  }

  go(hash: string) { window.location.hash = hash; }
  json(v: unknown) { return JSON.stringify(v, null, 2); }
  fieldError(key: string) {
    const v = this.error()?.errors?.[key];
    return v ? ([] as string[]).concat(v as any).join(' ') : '';
  }
}
