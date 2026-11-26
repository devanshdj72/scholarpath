import { useEffect, useState } from 'react';
import { getSession } from '../../lib/auth';
import { decryptText, encryptText } from '../../lib/crypto';
import { list, remove, save } from '../../lib/repo';
import type { JournalEntry } from '../../lib/types';
import { fmtDay, today } from '../../lib/util';
import { Alert, Button, Card, confirmDialog, Empty, FormModal, Loading, PageHeader, toast, useLive } from '../../ui/components';
import type { PP } from './common';

const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

export function JournalPage({ sid, mode }: PP) {
  if (mode === 'admin') return <><PageHeader title="Journal" /><Alert icon="lock">Journals are private to the student, encrypted with their personal key and never included in progress packages.</Alert></>;
  return <JournalInner sid={sid} />;
}

function JournalInner({ sid }: { sid: string }) {
  const s = getSession()!;
  const { data, loading } = useLive(() => list<JournalEntry>('journalEntries', { studentId: sid }), [sid]);
  const [plain, setPlain] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<Record<string, any> | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    (async () => {
      const out: Record<string, string> = {};
      for (const e of data || []) { try { out[e.id] = await decryptText(s.dek, e.enc); } catch { out[e.id] = '🔒 Cannot decrypt (password was reset by the administrator, not via recovery code).'; } }
      setPlain(out);
    })();
  }, [data, s.dek]);
  if (loading && !data) return <Loading />;
  const rows = (data || []).filter((e) => !q || (e.title + (plain[e.id] || '')).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <PageHeader title="Journal" sub="Private reflections and notes — encrypted on this device with your personal key." actions={<Button variant="primary" icon="pen" onClick={() => setEdit({ date: today(), mood: 3, title: '', body: '' })}>New entry</Button>} />
      <div className="search mb"><input placeholder="Search entries…" value={q} onChange={(e: any) => setQ(e.target.value)} aria-label="Search journal" /></div>
      {rows.length ? rows.map((e) => (
        <Card key={e.id} title={<span>{MOODS[e.mood - 1] || ''} {e.title || 'Untitled'}</span>} sub={fmtDay(e.date)}
          actions={<><Button size="sm" variant="ghost" icon="edit" aria-label="Edit entry" onClick={() => setEdit({ ...e, body: plain[e.id] || '' })} /><Button size="sm" variant="ghost" icon="trash" aria-label="Delete entry" onClick={async () => { if (await confirmDialog({ title: 'Delete entry?', danger: true, confirmText: 'Delete' })) await remove('journalEntries', e.id); }} /></>}>
          <p className="pre">{plain[e.id] ?? '…'}</p>
        </Card>)) : <Card><Empty icon="pen" title="No entries yet">Write a short reflection: what went well today, what got in the way, what to change tomorrow.</Empty></Card>}
      {edit && <FormModal title={edit.id ? 'Edit entry' : 'New entry'} initial={edit} onClose={() => setEdit(null)} wide
        fields={[{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'mood', label: 'Mood (1–5)', type: 'range', min: 1, max: 5, step: 1 }, { key: 'title', label: 'Title', full: true }, { key: 'body', label: 'Entry', type: 'textarea', required: true }]}
        onSubmit={async (v) => { const { body, ...rest } = v; await save('journalEntries', { ...rest, studentId: sid, mood: Number(v.mood), enc: await encryptText(s.dek, body) }); toast('Entry saved (encrypted)'); }} />}
    </>
  );
}
