import './assets/meethour-ui.css';
import './assets/meethour-ui.js';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import { start } from './backend';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// Asks the Node.js backend for an access token if it has credentials.
start();
