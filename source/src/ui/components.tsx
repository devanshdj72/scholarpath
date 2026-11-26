import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { z } from 'zod';
import { onChange } from '../lib/db';
import { cls } from '../lib/util';
import { Icon } from './icons';

// ---------------- live data hook ----------------
export function useLive<T>(fn: () => Promise<T>, deps: readonly unknown[] = []): { data: T | undefined; loading: boolean; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn); fnRef.current = fn;
  useEffect(() => {
    let alive = true; setLoading(true);
    fnRef.current().then((d) => { if (alive) { setData(d); setError(null); } }).catch((e: Error) => { if (alive) setError(e.message || String(e)); }).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  useEffect(() => { let t: number | undefined; return onChange(() => { window.clearTimeout(t); t = window.setTimeout(() => setTick((x) => x + 1), 30); }); }, []);
  return { data, loading, error, reload: () => setTick((x) => x + 1) };
}

// ---------------- global stores for toasts & dialogs ----------------
type ToastT = { id: number; msg: string; kind: 'ok' | 'err' | 'info' };
let toasts: ToastT[] = []; const tSubs = new Set<() => void>();
export function toast(msg: string, kind: ToastT['kind'] = 'ok') {
  const id = Date.now() + Math.random(); toasts = [...toasts, { id, msg, kind }]; tSubs.forEach((f) => f());
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); tSubs.forEach((f) => f()); }, kind === 'err' ? 6000 : 3200);
}
export function toastError(e: unknown) { toast((e as Error)?.message || String(e), 'err'); }
export function Toaster() {
  const list = useSyncExternalStore((cb) => { tSubs.add(cb); return () => { tSubs.delete(cb); }; }, () => toasts);
  return <div className="toasts" role="status" aria-live="polite">{list.map((t) => <div key={t.id} className={`toast toast-${t.kind}`}><Icon name={t.kind === 'err' ? 'alert' : t.kind === 'ok' ? 'check' : 'info'} size={16} />{t.msg}</div>)}</div>;
}

type Dlg = { title: string; body?: ReactNode; confirmText?: string; danger?: boolean; input?: { label: string; type?: string; placeholder?: string }; resolve: (v: string | boolean | null) => void };
let dlg: Dlg | null = null; const dSubs = new Set<() => void>();
const setDlg = (d: Dlg | null) => { dlg = d; dSubs.forEach((f) => f()); };
export function confirmDialog(o: Omit<Dlg, 'resolve' | 'input'>): Promise<boolean> { return new Promise((res) => setDlg({ ...o, resolve: (v) => res(!!v) })); }
export function promptDialog(o: Omit<Dlg, 'resolve'> & { input: NonNullable<Dlg['input']> }): Promise<string | null> { return new Promise((res) => setDlg({ ...o, resolve: (v) => res(typeof v === 'string' ? v : null) })); }
export function DialogHost() {
  const d = useSyncExternalStore((cb) => { dSubs.add(cb); return () => { dSubs.delete(cb); }; }, () => dlg);
  const [val, setVal] = useState('');
  useEffect(() => setVal(''), [d]);
  if (!d) return null;
  const close = (v: string | boolean | null) => { d.resolve(v); setDlg(null); };
  return (
    <Modal title={d.title} onClose={() => close(d.input ? null : false)} small footer={<>
      <Button variant="ghost" onClick={() => close(d.input ? null : false)}>Cancel</Button>
      <Button variant={d.danger ? 'danger' : 'primary'} onClick={() => close(d.input ? val : true)} data-testid="dialog-confirm">{d.confirmText || 'Confirm'}</Button></>}>
      {d.body && <div className="dlg-body">{d.body}</div>}
      {d.input && <label className="field"><span>{d.input.label}</span><input autoFocus type={d.input.type || 'text'} value={val} placeholder={d.input.placeholder} onChange={(e: any) => setVal(e.target.value)} onKeyDown={(e: any) => e.key === 'Enter' && close(val)} /></label>}
    </Modal>
  );
}

// ---------------- primitives ----------------
export function Button({ children, variant = 'secondary', size, icon, className, ...p }: { children?: ReactNode; variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'; size?: 'sm'; icon?: string; className?: string; [k: string]: any }) {
  return <button type="button" className={cls('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', !children && 'btn-icon', className)} {...p}>{icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />}{children}</button>;
}
export function Card({ title, actions, children, className, sub }: { title?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; sub?: ReactNode }) {
  return <section className={cls('card', className)}>{(title || actions) && <header className="card-h"><div><h3>{title}</h3>{sub && <p className="muted small">{sub}</p>}</div><div className="row gap-s">{actions}</div></header>}{children}</section>;
}
export function Badge({ children, tone = 'neutral', title }: { children: ReactNode; tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'teal'; title?: string }) {
  return <span className={`badge badge-${tone}`} title={title}>{children}</span>;
}
export function Progress({ value, tone, label }: { value: number; tone?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value || 0));
  const t = tone || (v >= 75 ? 'success' : v >= 45 ? 'primary' : v >= 25 ? 'warning' : 'danger');
  return <div className="progress" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label} title={`${Math.round(v)}%`}><div className={`progress-bar pb-${t}`} style={{ width: v + '%' }} /></div>;
}
export function Stat({ label, value, sub, icon, tone, title }: { label: string; value: ReactNode; sub?: ReactNode; icon?: string; tone?: string; title?: string }) {
  return <div className="stat" title={title}>{icon && <div className={`stat-ic ic-${tone || 'primary'}`}><Icon name={icon} size={18} /></div>}<div><div className="stat-l">{label}</div><div className="stat-v">{value}</div>{sub && <div className="stat-s">{sub}</div>}</div></div>;
}
export function Empty({ icon = 'folder', title, children, action }: { icon?: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><div className="empty-ic"><Icon name={icon} size={26} /></div><h4>{title}</h4>{children && <p className="muted">{children}</p>}{action}</div>;
}
export function Loading({ label = 'Loading…' }: { label?: string }) { return <div className="loading"><span className="spinner" />{label}</div>; }
export function ErrorBox({ error }: { error: string }) { return <div className="alert alert-danger"><Icon name="alert" />{error}</div>; }
export function Alert({ tone = 'info', children, icon }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; icon?: string }) {
  return <div className={`alert alert-${tone}`}><Icon name={icon || (tone === 'info' ? 'info' : tone === 'success' ? 'check' : 'alert')} size={16} /><div>{children}</div></div>;
}
export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return <div className="page-h"><div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>{actions && <div className="row gap-s wrap">{actions}</div>}</div>;
}
export function Tabs<T extends string>({ tabs, value, onChange: oc }: { tabs: { id: T; label: string; icon?: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return <div className="tabs" role="tablist">{tabs.map((t) => <button key={t.id} role="tab" aria-selected={value === t.id} className={cls('tab', value === t.id && 'active')} onClick={() => oc(t.id)}>{t.icon && <Icon name={t.icon} size={15} />}{t.label}{t.count != null && <span className="tab-c">{t.count}</span>}</button>)}</div>;
}
export function Seg<T extends string>({ options, value, onChange: oc }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return <div className="seg">{options.map((o) => <button key={o.id} className={cls(value === o.id && 'active')} onClick={() => oc(o.id)} aria-pressed={value === o.id}>{o.label}</button>)}</div>;
}
export function Modal({ title, children, onClose, footer, small, wide }: { title: ReactNode; children: ReactNode; onClose: () => void; footer?: ReactNode; small?: boolean; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e: any) => e.target === e.currentTarget && onClose()}>
      <div className={cls('modal', small && 'modal-sm', wide && 'modal-wide')} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <header className="modal-h"><h3>{title}</h3><Button variant="ghost" icon="x" onClick={onClose} aria-label="Close" /></header>
        <div className="modal-b">{children}</div>
        {footer && <footer className="modal-f">{footer}</footer>}
      </div>
    </div>
  );
}
export function Tip({ text }: { text: string }) { return <span className="tip" tabIndex={0} title={text} aria-label={text}><Icon name="info" size={13} /></span>; }

// ---------------- schema-driven forms ----------------
export type FieldDef = {
  key: string; label: string; type?: 'text' | 'textarea' | 'number' | 'date' | 'time' | 'select' | 'checkbox' | 'url' | 'multiselect' | 'range';
  options?: { value: string; label: string }[] | string[]; required?: boolean; min?: number; max?: number; step?: number; help?: string; full?: boolean; placeholder?: string; disabled?: boolean;
  show?: (v: Record<string, any>) => boolean;
};
const optList = (o: FieldDef['options']) => (o || []).map((x) => (typeof x === 'string' ? { value: x, label: x } : x));

export function buildSchema(fields: FieldDef[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of fields) {
    let s: z.ZodTypeAny;
    if (f.type === 'number' || f.type === 'range') {
      let n = z.coerce.number({ invalid_type_error: `${f.label} must be a number` });
      if (f.min != null) n = n.min(f.min, `${f.label} must be ≥ ${f.min}`);
      if (f.max != null) n = n.max(f.max, `${f.label} must be ≤ ${f.max}`);
      s = f.required ? n : z.union([z.literal('').transform(() => undefined), n]).optional();
    } else if (f.type === 'checkbox') s = z.boolean().optional();
    else if (f.type === 'multiselect') s = z.array(z.string()).optional();
    else if (f.type === 'url') s = z.string().trim().refine((v) => !v || /^https?:\/\/[^\s]+$/i.test(v), `${f.label} must start with http:// or https://`).optional();
    else if (f.type === 'date') s = f.required ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${f.label} is required`) : z.string().optional();
    else if (f.type === 'time') s = f.required ? z.string().regex(/^\d{2}:\d{2}$/, `${f.label} is required`) : z.string().optional();
    else s = f.required ? z.string().trim().min(1, `${f.label} is required`).max(5000) : z.string().max(20000).optional();
    shape[f.key] = f.required ? z.preprocess((v) => (v === null ? undefined : v), s) : z.preprocess((v) => (v === null ? undefined : v), s.optional());
  }
  return z.object(shape).passthrough();
}

export function FormFields({ fields, value, onChange: oc, errors }: { fields: FieldDef[]; value: Record<string, any>; onChange: (v: Record<string, any>) => void; errors?: Record<string, string> }) {
  return (
    <div className="form-grid">
      {fields.filter((f) => !f.show || f.show(value)).map((f) => {
        const v = value[f.key];
        const set = (x: unknown) => oc({ ...value, [f.key]: x });
        const id = 'f_' + f.key;
        const err = errors?.[f.key];
        let input: ReactNode;
        if (f.type === 'textarea') input = <textarea id={id} rows={3} value={v ?? ''} placeholder={f.placeholder} disabled={f.disabled} onChange={(e: any) => set(e.target.value)} />;
        else if (f.type === 'select') input = <select id={id} value={v ?? ''} disabled={f.disabled} onChange={(e: any) => set(e.target.value)}>{!f.required && <option value="">—</option>}{optList(f.options).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
        else if (f.type === 'multiselect') input = <select id={id} multiple value={v || []} disabled={f.disabled} onChange={(e: any) => set([...e.target.selectedOptions].map((o: HTMLOptionElement) => o.value))} size={Math.min(5, optList(f.options).length || 2)}>{optList(f.options).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
        else if (f.type === 'checkbox') return <label key={f.key} className={cls('check', f.full && 'full')}><input id={id} type="checkbox" checked={!!v} disabled={f.disabled} onChange={(e: any) => set(e.target.checked)} />{f.label}</label>;
        else if (f.type === 'range') input = <div className="row gap-s"><input id={id} type="range" min={f.min ?? 0} max={f.max ?? 100} step={f.step ?? 5} value={v ?? 0} disabled={f.disabled} onChange={(e: any) => set(Number(e.target.value))} /><span className="mono">{v ?? 0}</span></div>;
        else input = <input id={id} type={f.type === 'url' ? 'url' : f.type || 'text'} value={v ?? ''} min={f.min} max={f.max} step={f.step} placeholder={f.placeholder} disabled={f.disabled} onChange={(e: any) => set(e.target.value)} />;
        return (
          <label key={f.key} htmlFor={id} className={cls('field', (f.full || f.type === 'textarea') && 'full', err && 'has-err')}>
            <span>{f.label}{f.required && <em className="req">*</em>}{f.help && <Tip text={f.help} />}</span>
            {input}
            {err && <small className="err">{err}</small>}
          </label>
        );
      })}
    </div>
  );
}

export function FormModal({ title, fields, initial, onSubmit, onClose, submitText = 'Save', extra, wide }: {
  title: string; fields: FieldDef[]; initial: Record<string, any>; onSubmit: (v: Record<string, any>) => Promise<unknown> | unknown; onClose: () => void; submitText?: string; extra?: ReactNode; wide?: boolean;
}) {
  const [v, setV] = useState<Record<string, any>>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const schema = useMemo(() => buildSchema(fields.filter((f) => !f.show || f.show(v))), [fields, v]);
  const submit = async () => {
    const r = schema.safeParse(v);
    if (!r.success) { const e: Record<string, string> = {}; r.error.issues.forEach((i) => { e[String(i.path[0])] = i.message; }); setErrors(e); return; }
    setBusy(true);
    try { await onSubmit({ ...v, ...r.data }); onClose(); } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose} wide={wide} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} disabled={busy} data-testid="form-submit">{busy ? 'Saving…' : submitText}</Button></>}>
      <form onSubmit={(e: any) => { e.preventDefault(); submit(); }}>
        {extra}
        <FormFields fields={fields} value={v} onChange={setV} errors={errors} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

// ---------------- data table ----------------
export type Col<T> = { key: string; label: string; render?: (r: T) => ReactNode; sort?: (r: T) => string | number; className?: string; hideSm?: boolean };
export type FilterDef<T> = { key: string; label: string; options: { value: string; label: string }[]; test: (r: T, v: string) => boolean };
export function DataTable<T extends { id: string }>({ rows, cols, search, filters, actions, empty, onRow, initialSort, pageSize = 25, toolbar }: {
  rows: T[]; cols: Col<T>[]; search?: (r: T) => string; filters?: FilterDef<T>[]; actions?: (r: T) => ReactNode; empty?: ReactNode; onRow?: (r: T) => void;
  initialSort?: { key: string; dir: 1 | -1 }; pageSize?: number; toolbar?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const [fv, setFv] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    let r = rows;
    if (q && search) { const s = q.toLowerCase(); r = r.filter((x) => search(x).toLowerCase().includes(s)); }
    for (const f of filters || []) if (fv[f.key]) r = r.filter((x) => f.test(x, fv[f.key]));
    if (sort) { const c = cols.find((c) => c.key === sort.key); const g = c?.sort || ((x: T) => String((x as any)[sort.key] ?? '')); r = [...r].sort((a, b) => (g(a) > g(b) ? sort.dir : g(a) < g(b) ? -sort.dir : 0)); }
    return r;
  }, [rows, q, fv, sort, cols, filters, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const view = filtered.slice(page * pageSize, page * pageSize + pageSize);
  useEffect(() => setPage(0), [q, fv]);
  return (
    <div className="dt">
      {(search || filters?.length || toolbar) && (
        <div className="dt-bar">
          {search && <div className="search"><Icon name="search" size={15} /><input placeholder="Search…" value={q} onChange={(e: any) => setQ(e.target.value)} aria-label="Search" /></div>}
          {filters?.map((f) => <select key={f.key} value={fv[f.key] || ''} onChange={(e: any) => setFv({ ...fv, [f.key]: e.target.value })} aria-label={f.label}><option value="">{f.label}: all</option>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>)}
          <div className="grow" />{toolbar}
        </div>
      )}
      {!filtered.length ? (empty || <Empty title="Nothing here yet" />) : (
        <div className="table-wrap">
          <table>
            <thead><tr>{cols.map((c) => <th key={c.key} className={cls(c.className, c.hideSm && 'hide-sm')}><button className="th-btn" onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: (sort.dir * -1) as 1 | -1 } : { key: c.key, dir: 1 })}>{c.label}{sort?.key === c.key && <Icon name={sort.dir === 1 ? 'chevD' : 'chevR'} size={12} />}</button></th>)}{actions && <th className="ta-r">Actions</th>}</tr></thead>
            <tbody>{view.map((r) => <tr key={r.id} className={cls(onRow && 'clickable')} onClick={() => onRow?.(r)} tabIndex={onRow ? 0 : undefined} onKeyDown={(e: any) => onRow && e.key === 'Enter' && onRow(r)}>
              {cols.map((c) => <td key={c.key} className={cls(c.className, c.hideSm && 'hide-sm')} data-label={c.label}>{c.render ? c.render(r) : String((r as any)[c.key] ?? '—')}</td>)}
              {actions && <td className="ta-r nowrap" onClick={(e: any) => e.stopPropagation()}>{actions(r)}</td>}
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {pages > 1 && <div className="dt-pager"><Button size="sm" variant="ghost" icon="chevL" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page" /><span className="muted small">Page {page + 1} of {pages} · {filtered.length} rows</span><Button size="sm" variant="ghost" icon="chevR" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page" /></div>}
    </div>
  );
}

export const STATUS_TONE: Record<string, 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'teal'> = {
  completed: 'success', achieved: 'success', approved: 'success', mentor_verified: 'success', admit: 'success', awarded: 'success', done: 'success', confident: 'success', fresh: 'success', low: 'success',
  in_progress: 'primary', active: 'primary', practising: 'primary', submitted: 'teal', evidence_submitted: 'teal', interview: 'teal', preparing: 'primary', learning: 'info',
  partial: 'warning', rescheduled: 'info', pending: 'neutral', planned: 'neutral', not_started: 'neutral', researching: 'info', student_reported: 'info', medium: 'warning', stale: 'warning', waitlist: 'warning',
  missed: 'danger', rejected: 'danger', reject: 'danger', blocked: 'danger', high: 'danger', critical: 'danger', overdue: 'danger', never: 'danger',
  cancelled: 'neutral', dropped: 'neutral', withdrawn: 'neutral', local: 'info', not_reported: 'neutral',
};
export const label = (s?: string | null) => (s || '—').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export function StatusBadge({ s }: { s?: string | null }) { return <Badge tone={STATUS_TONE[s || ''] || 'neutral'}>{label(s)}</Badge>; }
export function DemoTag({ demo }: { demo?: boolean }) { return demo ? <Badge tone="warning" title="Demonstration data">Demo</Badge> : null; }
