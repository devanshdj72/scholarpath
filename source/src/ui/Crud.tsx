import { useState, type ReactNode } from 'react';
import type { StoreName } from '../lib/db';
import { list, logActivity, remove, save } from '../lib/repo';
import type { Base } from '../lib/types';
import { Button, Card, confirmDialog, DataTable, FormModal, Loading, PageHeader, toast, toastError, useLive, type Col, type FieldDef, type FilterDef } from './components';

/** Generic list + form page for simple record types. */
export function CrudPage<T extends Base>(p: {
  store: StoreName; studentId: string | null; title: string; sub?: ReactNode; noun: string; fields: FieldDef[]; cols: Col<T>[]; search?: (r: T) => string;
  filters?: FilterDef<T>[]; defaults?: Partial<T>; readOnly?: boolean; includeGlobal?: boolean; before?: ReactNode; transform?: (v: Record<string, any>) => Record<string, any>;
  rowsFilter?: (r: T) => boolean; toForm?: (r: Partial<T>) => Record<string, any>; extraActions?: (r: T) => ReactNode; empty?: ReactNode; validate?: (v: Record<string, any>) => string | null;
}) {
  const { data, loading } = useLive(() => list<T>(p.store, { studentId: p.studentId, includeGlobal: p.includeGlobal }), [p.store, p.studentId]);
  const [edit, setEdit] = useState<Partial<T> | null>(null);
  if (loading && !data) return <Loading />;
  const rows = (data || []).filter(p.rowsFilter || (() => true));
  const canEdit = (r: T) => !p.readOnly && (p.studentId === null ? r.studentId == null : r.studentId === p.studentId);
  return (
    <>
      <PageHeader title={p.title} sub={p.sub} actions={!p.readOnly && <Button variant="primary" icon="plus" onClick={() => setEdit({ ...(p.defaults || {}) } as Partial<T>)} data-testid={`new-${p.store}`}>Add {p.noun}</Button>} />
      {p.before}
      <Card>
        <DataTable rows={rows} cols={p.cols} search={p.search} filters={p.filters} empty={p.empty}
          actions={(r) => <>{p.extraActions?.(r)}{canEdit(r) && <><Button size="sm" variant="ghost" icon="edit" aria-label={`Edit ${p.noun}`} onClick={() => setEdit(r)} />
            <Button size="sm" variant="ghost" icon="trash" aria-label={`Delete ${p.noun}`} onClick={async () => { if (await confirmDialog({ title: `Delete ${p.noun}?`, danger: true, confirmText: 'Delete' })) { try { await remove(p.store, r.id); toast('Deleted'); } catch (e) { toastError(e); } } }} /></>}</>} />
      </Card>
      {edit && <FormModal title={(edit as Base).id ? `Edit ${p.noun}` : `Add ${p.noun}`} fields={p.fields} initial={p.toForm ? p.toForm(edit) : (edit as Record<string, any>)} wide={p.fields.length > 6} onClose={() => setEdit(null)}
        onSubmit={async (v) => {
          const err = p.validate?.(v); if (err) throw new Error(err);
          const out = p.transform ? p.transform(v) : v;
          await save(p.store, { ...out, studentId: p.studentId });
          await logActivity(`${p.noun} ${(v as Base).id ? 'updated' : 'added'}`, String(v.title || v.name || v.university || ''), p.studentId);
          toast(`${p.noun[0].toUpperCase() + p.noun.slice(1)} saved`);
        }} />}
    </>
  );
}
