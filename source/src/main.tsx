import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { openDb } from './lib/db';
import { syncScholarshipLibrary } from './lib/scholarshipLibrary';

document.documentElement.dataset.theme = localStorage.getItem('sp_theme') || 'dark';
openDb().then(() => syncScholarshipLibrary()).catch((e) => { document.body.innerHTML = `<p style="padding:2rem;font-family:system-ui">SCHOLARPATH could not open its local database: ${String(e?.message || e)}. Private/incognito windows may block storage.</p>`; });
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration failed', e)); });
}
