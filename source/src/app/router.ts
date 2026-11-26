import { useSyncExternalStore } from 'react';

const subscribe = (cb: () => void) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); };
const snap = () => window.location.hash || '#/';
export function useRoute(): { path: string[]; query: URLSearchParams } {
  const h = useSyncExternalStore(subscribe, snap);
  const [p, q] = h.replace(/^#\/?/, '').split('?');
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q || '') };
}
export function navigate(to: string) { if (window.location.hash !== '#' + to) window.location.hash = to; }
