export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

// ---- Local-date helpers (all calendar maths uses the device's local time zone, as YYYY-MM-DD strings,
// so DST shifts and UTC offsets such as +05:30 never move a session to another day) ----
export const pad = (n: number) => String(n).padStart(2, '0');
export function ymd(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0); // noon avoids DST edge cases
}
export const today = () => ymd();
export function addDays(s: string, n: number): string {
  const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d);
}
export function addMonths(s: string, n: number): string {
  const d = parseYmd(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last)); return ymd(d);
}
export function weekStart(s: string): string { // Monday
  const d = parseYmd(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return ymd(d);
}
export function monthStart(s: string): string { return s.slice(0, 8) + '01'; }
export function monthEnd(s: string): string { const d = parseYmd(monthStart(s)); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); }
export function daysBetween(a: string, b: string): number {
  return Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 86400000);
}
export function rangeDays(from: string, to: string): string[] {
  const out: string[] = []; let c = from; let guard = 0;
  while (c <= to && guard++ < 1000) { out.push(c); c = addDays(c, 1); }
  return out;
}
export function toMin(hhmm: string): number { const [h, m] = (hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); }
export function fromMin(m: number): string { m = Math.max(0, Math.min(24 * 60 - 1, Math.round(m))); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
export const fmtDate = (s?: string | null) => s ? parseYmd(s.slice(0, 10)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const fmtDay = (s: string) => parseYmd(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDateTime = (s?: string | null) => s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
export const fmtHours = (min: number) => `${(min / 60).toFixed(1)} h`;
export const pct = (n: number) => `${Math.round(n)}%`;
export function relDays(s?: string | null): string {
  if (!s) return '—';
  const d = daysBetween(today(), s.slice(0, 10));
  if (d === 0) return 'today'; if (d === 1) return 'tomorrow'; if (d === -1) return 'yesterday';
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
}
export function ageDays(iso?: string | null): number | null {
  if (!iso) return null; return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

// deterministic JSON for checksums
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stableStringify(o[k])).join(',') + '}';
}

export function b64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toCsv(rows: Record<string, unknown>[], cols?: string[]): string {
  if (!rows.length) return (cols || []).join(',') + '\n';
  const keys = cols || [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return '';
    let s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // CSV/formula-injection guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n') + '\n';
}

export function download(name: string, data: BlobPart, type = 'application/octet-stream') {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
export function readFile(file: File): Promise<ArrayBuffer> { return file.arrayBuffer(); }

export function clamp(n: number, a = 0, b = 100) { return Math.max(a, Math.min(b, n)); }
export function by<T>(f: (x: T) => string | number, dir: 1 | -1 = 1) { return (a: T, b: T) => (f(a) > f(b) ? dir : f(a) < f(b) ? -dir : 0); }
export function cls(...a: (string | false | null | undefined)[]) { return a.filter(Boolean).join(' '); }
export function sum(a: number[]) { return a.reduce((x, y) => x + (Number.isFinite(y) ? y : 0), 0); }
