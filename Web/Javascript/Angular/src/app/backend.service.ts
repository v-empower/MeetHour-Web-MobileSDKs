// Connection to Meet Hour through the Node.js example's /api backend.
// The backend holds the client secret and password; this app keeps only the access token, in memory.
// The SDK's MeetHourApiService is pointed at the backend, which forwards /api/v1.2/... to Meet Hour.
import { HttpClient, HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { ENDPOINTS, MeetHourApiService } from 'angular-meethour';
import type { EndpointName } from 'angular-meethour';
import { firstValueFrom, tap } from 'rxjs';

/** The token backend: the Node.js example (Web/Javascript/NodeJS). Change it if yours runs elsewhere. */
export const BACKEND = 'http://localhost:3000';

export interface Call { method: string; url: string; body: unknown; status: number; response: unknown }
export interface BackendConfig { configured: boolean; api_key: string; base_url: string }

/** Every request the SDK sends, for the "API calls on this page" panel. */
export const calls = signal<Call[]>([]);

export const recordCalls: HttpInterceptorFn = (req, next) => {
  if (!/\/api\/v1\.\d\//.test(req.url)) return next(req);
  const entry: Call = { method: req.method, url: req.urlWithParams, body: req.body instanceof FormData ? '(multipart form data)' : req.body ?? {}, status: 0, response: null };
  calls.update(c => [...c, entry]);
  const done = () => calls.update(c => [...c]);
  return next(req).pipe(tap({
    next: ev => { if (ev instanceof HttpResponse) { entry.status = ev.status; entry.response = ev.body; done(); } },
    error: (e: HttpErrorResponse) => { entry.status = e.status; entry.response = e.error; done(); }
  }));
};

@Injectable({ providedIn: 'root' })
export class Backend {
  readonly api = inject(MeetHourApiService);
  private readonly http = inject(HttpClient);

  readonly token = signal('');
  readonly user = signal({ email: '', name: '' });
  readonly error = signal('');
  readonly config = signal<BackendConfig | null>(null);

  constructor() {
    this.api.configure({ baseUrl: BACKEND });
  }

  /** Runs an SDK call (an Observable) and returns its decoded body. */
  call<T = any>(obs: import('rxjs').Observable<T>): Promise<T> {
    return firstValueFrom(obs);
  }

  async loadConfig(): Promise<BackendConfig> {
    try {
      const c = await firstValueFrom(this.http.get<BackendConfig>(`${BACKEND}/api/config`));
      this.config.set(c);
      return c;
    } catch (e) {
      throw new Error(this.message(e));
    }
  }

  async connect(): Promise<void> {
    try {
      const t = await firstValueFrom(this.http.post<{ access_token: string; user?: { email: string; name: string } }>(`${BACKEND}/api/token`, {}));
      this.api.setAccessToken(t.access_token);
      this.user.set(t.user || { email: '', name: '' });
      this.error.set('');
      this.token.set(t.access_token);
    } catch (e) {
      this.api.setAccessToken(undefined);
      this.token.set('');
      this.error.set(this.message(e));
      throw new Error(this.error());
    }
  }

  disconnect() {
    this.api.setAccessToken(undefined);
    this.token.set('');
    this.user.set({ email: '', name: '' });
    this.error.set('');
  }

  async start() {
    try {
      const c = await this.loadConfig();
      if (!c.configured) {
        this.error.set('The Node.js backend has no Meet Hour credentials yet. Fill in Web/Javascript/NodeJS/.env and restart it.');
        return;
      }
      await this.connect();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  hasEndpoint(name: string): boolean {
    return Object.prototype.hasOwnProperty.call(ENDPOINTS, name);
  }

  pendingMessage(name: string): string {
    return `${name} isn't in the installed Meet Hour SDK yet. It ships in the next SDK build; reinstall the SDK and this works without code changes.`;
  }

  /**
   * Calls an SDK method by name with api.call(). Methods the installed SDK build doesn't have yet (the v1.2
   * webinar additions) reject with { pending } so the page shows a notice instead of an error.
   */
  sdkCall<T = any>(name: string, body: object): Promise<T> {
    if (!this.hasEndpoint(name)) return Promise.reject({ pending: true, message: this.pendingMessage(name) });
    return firstValueFrom(this.api.call<T>(name as EndpointName, body));
  }

  /** Saves text (the registrants CSV) as a file in the browser. */
  download(filename: string, content: string, type = 'text/csv') {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  webhookEvents() {
    return firstValueFrom(this.http.get<{ events: any[] }>(`${BACKEND}/api/webhooks/events`));
  }

  private message(e: unknown): string {
    const err = e as HttpErrorResponse;
    if (err && err.status === 0) return `Could not reach the Node.js backend at ${BACKEND}. Start it with npm start in Web/Javascript/NodeJS.`;
    return err?.error?.message || err?.message || String(e);
  }
}
