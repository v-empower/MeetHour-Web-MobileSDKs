import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withHashLocation } from '@angular/router';
import { provideMeetHour } from 'angular-meethour';

import { App, routes } from './app/app';
import { BACKEND, recordCalls } from './app/backend.service';

bootstrapApplication(App, {
  providers: [
    provideRouter(routes, withHashLocation()),
    provideHttpClient(withInterceptors([recordCalls])),
    // The SDK calls the Node.js backend, which forwards /api/v1.2/... to Meet Hour. No secret in the browser.
    provideMeetHour({ baseUrl: BACKEND })
  ]
}).catch(err => console.error(err));
