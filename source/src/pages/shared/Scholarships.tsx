import { useMemo, useState } from 'react';
import { list, logActivity, remove, save } from '../../lib/repo';
import { checklistItems, LIBRARY_CHECKED, libraryEntry, SCHOLARSHIP_LIBRARY, type LibraryScholarship } from '../../lib/scholarshipLibrary';
import type { Scholarship, ScholarshipApp } from '../../lib/types';
import { cls, daysBetween, fmtDate, relDays, today } from '../../lib/util';
import { Alert, Badge, Button, Card, confirmDialog, Empty, FormFields, FormModal, Loading, Modal, PageHeader, Progress, Stat, StatusBadge, Tabs, toast, toastError, useLive, type FieldDef } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { SCH_FIELDS } from './Records';
import type { PP } from './common';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VERDICT_TONE: Record<string, 'success' | 'primary' | 'warning' | 'info' | 'neutral' | 'danger' | 'teal'> = {
  'Top pick': 'success', 'Good fit': 'primary', 'Later (needs work experience)': 'warning', 'Backup path': 'info', 'Art path': 'teal', 'Not eligible for MBA/MS-AI': 'danger',
};
const STATUSES = ['researching', 'preparing', 'submitted', 'interview', 'awarded', 'rejected', 'withdrawn'];

function progressOf(a: ScholarshipApp, s?: Scholarship) {
  if (!s) return 0;
  const items = checklistItems(s); const done = items.filter((i) => a.checklist?.[i]).length;
  return items.length ? (done / items.length) * 100 : 0;
}

export function ScholarshipsPage({ sid, mode }: PP) {
  const { data, loading } = useLive(async () => ({ sch: await list<Scholarship>('scholarships', { studentId: sid, includeGlobal: true }), apps: await list<ScholarshipApp>('scholarshipApplications', { studentId: sid }) }), [sid]);
  const [tab, setTab] = useState<'library' | 'mine' | 'tests' | 'calendar'>('library');
  const [track, setTrack] = useState(''); const [verdict, setVerdict] = useState(''); const [q, setQ] = useState('');
  const [detail, setDetail] = useState<LibraryScholarship | null>(null);
  const [open, setOpen] = useState<ScholarshipApp | null>(null);
  const [own, setOwn] = useState(false);
  const ro = mode === 'admin';
  const sch = data?.sch || []; const apps = data?.apps || [];
  const appOfKey = (key: string) => apps.find((a) => sch.find((s) => s.id === a.scholarshipId)?.libraryKey === key);
  const libRows = useMemo(() => SCHOLARSHIP_LIBRARY.filter((e) => (!track || e.tracks.includes(track as never)) && (!verdict || e.verdict === verdict) && (!q || (e.name + e.provider + e.destination).toLowerCase().includes(q.toLowerCase()))), [track, verdict, q]);
  if (loading && !data) return <Loading />;

  const startTracking = async (e: LibraryScholarship) => {
    const rec = sch.find((s) => s.libraryKey === e.key);
    if (!rec) return toast('Library is still loading — reload the page once.', 'err');
    try { await save('scholarshipApplications', { studentId: sid, scholarshipId: rec.id, status: 'researching', checklist: {} }); await logActivity('Scholarship tracked', e.name, sid); toast(`Tracking ${e.name}`); } catch (err) { toastError(err); }
  };
  const tracked = apps.map((a) => ({ a, s: sch.find((x) => x.id === a.scholarshipId) })).filter((x) => x.s);
  const testsNeeded = (() => {
    const m = new Map<string, string[]>();
    for (const { s } of tracked) { const e = libraryEntry(s!.libraryKey); for (const t of e?.tests || []) m.set(t, [...(m.get(t) || []), e!.name]); }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  })();
  const awarded = tracked.filter((x) => x.a.status === 'awarded').length;

  return (
    <>
      <PageHeader title="Scholarships" sub={`A researched library of ${SCHOLARSHIP_LIBRARY.length} scholarships for an MBA abroad (with MS and art backups), plus tracking for every application. Checked ${fmtDate(LIBRARY_CHECKED)} — always confirm on the official page.`}
        actions={!ro && <Button icon="plus" onClick={() => setOwn(true)}>Add another scholarship</Button>} />
      <div className="stats">
        <Stat icon="award" label="In library" value={SCHOLARSHIP_LIBRARY.length} sub={`${SCHOLARSHIP_LIBRARY.filter((e) => e.verdict === 'Top pick').length} top picks`} />
        <Stat icon="target" label="Tracking" value={tracked.length} sub={`${tracked.filter((x) => ['submitted', 'interview'].includes(x.a.status)).length} submitted`} tone="teal" />
        <Stat icon="check" label="Awarded" value={awarded} tone="success" />
        <Stat icon="book" label="Tests needed" value={testsNeeded.length} sub="across tracked scholarships" tone="warning" />
      </div>
      <Tabs tabs={[{ id: 'library', label: 'Library', count: SCHOLARSHIP_LIBRARY.length }, { id: 'mine', label: ro ? 'Student applications' : 'My applications', count: tracked.length }, { id: 'tests', label: 'Tests & documents' }, { id: 'calendar', label: 'Deadline calendar' }]} value={tab} onChange={setTab} />

      {tab === 'library' && <>
        <div className="dt-bar">
          <div className="search"><Icon name="search" size={15} /><input placeholder="Search scholarships…" value={q} onChange={(e: any) => setQ(e.target.value)} aria-label="Search scholarships" /></div>
          <select value={track} onChange={(e: any) => setTrack(e.target.value)} aria-label="Path"><option value="">Path: all</option>{['MBA', 'MiM', 'MS backup', 'Art', 'Any master'].map((t) => <option key={t}>{t}</option>)}</select>
          <select value={verdict} onChange={(e: any) => setVerdict(e.target.value)} aria-label="Fit"><option value="">Fit: all</option>{Object.keys(VERDICT_TONE).map((v) => <option key={v}>{v}</option>)}</select>
        </div>
        <div className="sch-grid">{libRows.map((e) => { const a = appOfKey(e.key); return (
          <div key={e.key} className="sch-card" data-testid={`lib-${e.key}`}>
            <div className="row gap-xs wrap"><Badge tone={VERDICT_TONE[e.verdict]}>{e.verdict}</Badge><Badge tone="neutral">{e.funding}</Badge>{a && <StatusBadge s={a.status} />}</div>
            <h3>{e.name}</h3>
            <div className="muted small">{e.provider} · {e.destination}</div>
            <div className="sch-amt">{e.amount}</div>
            <div className="kv small"><span>Deadline</span><b>{e.timeline.deadline}</b><span>Work exp.</span><b>{e.workExperience}</b><span>Tests</span><b>{e.tests.join(' · ')}</b></div>
            <div className="sch-when"><Icon name="calendar" size={13} /> {e.whenRishita}</div>
            <div className="row gap-s mt-auto"><Button size="sm" onClick={() => setDetail(e)}>Full details</Button>{!ro && (a ? <Button size="sm" variant="ghost" onClick={() => setOpen(a)}>Open tracker</Button> : <Button size="sm" variant="primary" icon="plus" onClick={() => startTracking(e)}>Track</Button>)}</div>
          </div>); })}</div>
        {!libRows.length && <Card><Empty title="No scholarships match these filters" /></Card>}
      </>}

      {tab === 'mine' && <Card>
        {tracked.length ? tracked.sort((x, y) => (x.a.targetDeadline || '9').localeCompare(y.a.targetDeadline || '9')).map(({ a, s }) => { const e = libraryEntry(s!.libraryKey); const p = progressOf(a, s); return (
          <div key={a.id} className="trk-row" onClick={() => !ro && setOpen(a)} tabIndex={0} role="button">
            <div className="grow"><div className="row gap-xs wrap"><b>{s!.name}</b><StatusBadge s={a.status} />{e && <Badge tone={VERDICT_TONE[e.verdict]}>{e.verdict}</Badge>}</div>
              <div className="muted small">{a.nextStep ? `Next: ${a.nextStep}` : e ? e.timeline.deadline : s!.deadline ? `Deadline ${fmtDate(s!.deadline)}` : ''}{a.targetDeadline ? ` · My deadline ${fmtDate(a.targetDeadline)} (${relDays(a.targetDeadline)})` : ''}{a.amountAwarded ? ` · Awarded: ${a.amountAwarded}` : ''}</div></div>
            <div className="pa"><Progress value={p} /><span className="mono small">{Math.round(p)}%</span></div>
          </div>); }) : <Empty icon="award" title="Nothing tracked yet" action={<Button variant="primary" onClick={() => setTab('library')}>Browse the library</Button>}>Open the library, read the details, and tap “Track” on each scholarship you plan to apply for.</Empty>}
      </Card>}

      {tab === 'tests' && <div className="two-col">
        <Card title="Tests and interviews needed" sub="Combined from every scholarship being tracked.">
          {testsNeeded.length ? testsNeeded.map(([t, who]) => <div key={t} className="topic"><span className="grow"><b>{t}</b><div className="muted small">{who.join(', ')}</div></span><Badge tone="primary">{who.length}</Badge></div>) : <Empty title="Track scholarships to see the tests you need" />}
        </Card>
        <Card title="Documents to prepare once, reuse everywhere">
          {(() => { const m = new Map<string, number>(); tracked.forEach(({ s }) => checklistItems(s!).filter((i) => i.startsWith('Document: ')).forEach((i) => m.set(i.slice(10), (m.get(i.slice(10)) || 0) + 1)));
            const rows = [...m.entries()].sort((a, b) => b[1] - a[1]);
            return rows.length ? rows.map(([d, n]) => <div key={d} className="topic"><span className="grow">{d}</span><Badge>{n}</Badge></div>) : <Empty title="No tracked scholarships yet" />; })()}
        </Card>
      </div>}

      {tab === 'calendar' && <Card sub="Typical closing month of each scholarship (dates shift slightly every year). Tracked ones are highlighted.">
        <div className="cal12">{MONTHS.map((m, i) => { const items = SCHOLARSHIP_LIBRARY.filter((e) => e.deadlineMonth === i + 1); const own = tracked.filter(({ s, a }) => !s!.libraryKey && (a.targetDeadline || s!.deadline)?.slice(5, 7) === String(i + 1).padStart(2, '0'));
          return <div key={m} className="cal12-m"><b>{m}</b>{items.map((e) => <button key={e.key} className={cls('cal12-i', appOfKey(e.key) && 'on')} onClick={() => setDetail(e)}>{e.name}</button>)}{own.map(({ s }) => <span key={s!.id} className="cal12-i on">{s!.name}</span>)}{!items.length && !own.length && <span className="muted small">—</span>}</div>; })}</div>
      </Card>}

      {detail && <DetailModal e={detail} tracked={!!appOfKey(detail.key)} ro={ro} onTrack={() => { startTracking(detail); setDetail(null); }} onClose={() => setDetail(null)} />}
      {open && <TrackerModal a={open} s={sch.find((x) => x.id === open.scholarshipId)!} onClose={() => setOpen(null)} />}
      {own && <FormModal title="Add a scholarship" fields={SCH_FIELDS} initial={{ funding: 'partial' }} wide onClose={() => setOwn(false)} onSubmit={async (v) => { const s = await save<Scholarship>('scholarships', { ...v, studentId: sid }); await save('scholarshipApplications', { studentId: sid, scholarshipId: s.id, status: 'researching', checklist: {}, targetDeadline: v.deadline }); toast('Scholarship added and tracked'); }} />}
    </>
  );
}

function Section({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return <div className="sch-sec"><h4>{title}</h4><ul className="list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>;
}

function DetailModal({ e, tracked, ro, onTrack, onClose }: { e: LibraryScholarship; tracked: boolean; ro: boolean; onTrack: () => void; onClose: () => void }) {
  return (
    <Modal title={e.name} wide onClose={onClose} footer={<><a className="btn btn-secondary" href={e.url} target="_blank" rel="noopener noreferrer"><Icon name="link" size={15} />Official page</a><div className="grow" />{!ro && !tracked && <Button variant="primary" icon="plus" onClick={onTrack}>Track this scholarship</Button>}<Button onClick={onClose}>Close</Button></>}>
      <div className="row gap-xs wrap mb"><Badge tone={VERDICT_TONE[e.verdict]}>{e.verdict}</Badge><Badge>{e.funding}</Badge>{e.tracks.map((t) => <Badge key={t} tone="info">{t}</Badge>)}</div>
      <div className="kv">
        <span>Provider</span><b>{e.provider}</b><span>Where</span><b>{e.destination}</b><span>Amount</span><b>{e.amount}</b><span>Awards</span><b>{e.awards}</b>
        <span>Work experience</span><b>{e.workExperience}</b><span>Age limit</span><b>{e.ageLimit}</b><span>How to apply</span><b>{e.applyVia}</b>
        <span>Opens</span><b>{e.timeline.opens || '—'}</b><span>Deadline</span><b>{e.timeline.deadline}</b>{e.timeline.interview && <><span>Interview</span><b>{e.timeline.interview}</b></>}{e.timeline.results && <><span>Results</span><b>{e.timeline.results}</b></>}
      </div>
      <Alert tone="info" icon="calendar"><b>For Rishita:</b> {e.whenRishita}</Alert>
      <div className="two-col">
        <Section title="What it covers" items={e.covers} />
        <Section title="Eligibility" items={e.eligibility} />
        <Section title="Watch out" items={e.notEligible} />
        <Section title="Tests & interviews" items={e.tests} />
        <Section title="Documents" items={e.documents} />
        <Section title="Selection steps" items={e.selection} />
        <Section title="Conditions" items={e.conditions} />
      </div>
      <p className="muted small">Source: {e.source}. Checked {fmtDate(LIBRARY_CHECKED)}. Rules and amounts change yearly — confirm on the official page before applying.</p>
    </Modal>
  );
}

function TrackerModal({ a, s, onClose }: { a: ScholarshipApp; s: Scholarship; onClose: () => void }) {
  const items = checklistItems(s);
  const [v, setV] = useState<Record<string, any>>({ ...a });
  const [ck, setCk] = useState<Record<string, boolean>>(a.checklist || {});
  const fields: FieldDef[] = [
    { key: 'status', label: 'Status', type: 'select', options: STATUSES, required: true },
    { key: 'targetDeadline', label: 'My deadline (this year)', type: 'date' }, { key: 'submittedOn', label: 'Submitted on', type: 'date' },
    { key: 'interviewDate', label: 'Interview date', type: 'date' }, { key: 'amountAwarded', label: 'Amount awarded' },
    { key: 'nextStep', label: 'Next step', full: true, placeholder: 'e.g. Ask Prof. Rao for reference by 10 Jan' },
    { key: 'result', label: 'Result notes' }, { key: 'notes', label: 'Notes', type: 'textarea' },
  ];
  const done = items.filter((i) => ck[i]).length;
  const saveIt = async () => { try { await save('scholarshipApplications', { ...v, id: a.id, checklist: ck }); await logActivity('Scholarship updated', `${s.name}: ${v.status}`, a.studentId); toast('Saved'); onClose(); } catch (e) { toastError(e); } };
  const left = v.targetDeadline ? daysBetween(today(), v.targetDeadline) : null;
  return (
    <Modal title={s.name} wide onClose={onClose} footer={<><Button variant="ghost" icon="trash" onClick={async () => { if (await confirmDialog({ title: 'Stop tracking?', body: 'Your checklist and notes for this scholarship are removed.', danger: true, confirmText: 'Stop tracking' })) { await remove('scholarshipApplications', a.id); onClose(); } }}>Stop tracking</Button><div className="grow" /><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={saveIt} data-testid="tracker-save">Save</Button></>}>
      {left != null && <Alert tone={left < 0 ? 'danger' : left <= 14 ? 'warning' : 'info'}>{left < 0 ? `Your deadline passed ${-left} days ago.` : `${left} days to your deadline.`}</Alert>}
      <div className="row gap-s mb"><Progress value={items.length ? (done / items.length) * 100 : 0} /><span className="mono small">{done}/{items.length} ready</span></div>
      <div className="ck-list">{items.map((i) => <label key={i} className="check"><input type="checkbox" checked={!!ck[i]} onChange={(e: any) => setCk({ ...ck, [i]: e.target.checked })} />{i}</label>)}</div>
      <FormFields fields={fields} value={v} onChange={setV} />
    </Modal>
  );
}
