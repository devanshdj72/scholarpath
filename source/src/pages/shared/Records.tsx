import { useState } from 'react';
import { appReadiness } from '../../lib/analytics';
import { getSession } from '../../lib/auth';
import { decryptBytes, encryptBytes } from '../../lib/crypto';
import { DOC_CATEGORIES } from '../../lib/presets';
import { getSettings, list, logActivity, remove, save } from '../../lib/repo';
import type { DocumentRec, Resource, Scholarship, ScholarshipApp, Shortlist, UniApp, University } from '../../lib/types';
import { daysBetween, download, fmtDate, relDays, today } from '../../lib/util';
import { Alert, Badge, Button, Card, confirmDialog, DataTable, Empty, FormModal, Loading, PageHeader, Progress, StatusBadge, toast, toastError, useLive, type FieldDef } from '../../ui/components';
import { CrudPage } from '../../ui/Crud';
import { catOpts, type PP } from './common';

export const UNI_FIELDS: FieldDef[] = [
  { key: 'university', label: 'University', required: true }, { key: 'programme', label: 'Programme', required: true },
  { key: 'country', label: 'Country', required: true }, { key: 'city', label: 'City' }, { key: 'degree', label: 'Degree' }, { key: 'duration', label: 'Duration' },
  { key: 'tuition', label: 'Tuition' }, { key: 'livingCosts', label: 'Living costs' }, { key: 'deadline', label: 'Application deadline', type: 'date' },
  { key: 'entryRequirements', label: 'Entry requirements', type: 'textarea' }, { key: 'examRequirements', label: 'Exam requirements' }, { key: 'englishRequirements', label: 'English requirements' },
  { key: 'scholarshipOptions', label: 'Scholarship options' }, { key: 'website', label: 'Official website', type: 'url', placeholder: 'https://' }, { key: 'notes', label: 'Notes', type: 'textarea' },
];
export const SCH_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Scholarship', required: true }, { key: 'provider', label: 'Provider', required: true }, { key: 'country', label: 'Country' }, { key: 'university', label: 'University' },
  { key: 'funding', label: 'Funding', type: 'select', options: [{ value: 'full', label: 'Full' }, { value: 'partial', label: 'Partial' }], required: true }, { key: 'amount', label: 'Funding amount' },
  { key: 'deadline', label: 'Deadline', type: 'date' }, { key: 'eligibility', label: 'Eligibility', type: 'textarea' }, { key: 'documents', label: 'Documents required', type: 'textarea' }, { key: 'url', label: 'Application URL', type: 'url', placeholder: 'https://' },
];
const uniCols = [
  { key: 'university', label: 'University', render: (u: University) => <div><b>{u.university}</b>{u.demo && <> <Badge tone="warning">Demo</Badge></>}<div className="muted small">{u.programme}</div></div> },
  { key: 'country', label: 'Country', render: (u: University) => `${u.country}${u.city ? ', ' + u.city : ''}` },
  { key: 'deadline', label: 'Deadline', render: (u: University) => (u.deadline ? `${fmtDate(u.deadline)} (${relDays(u.deadline)})` : '—'), sort: (u: University) => u.deadline || 'z' },
  { key: 'tuition', label: 'Tuition', hideSm: true }, { key: 'englishRequirements', label: 'English', hideSm: true },
  { key: 'website', label: 'Website', render: (u: University) => (u.website ? <a href={u.website} target="_blank" rel="noopener noreferrer" onClick={(e: any) => e.stopPropagation()}>Open</a> : '—'), hideSm: true },
];

export function UniversityDatabase() {
  return <CrudPage<University> store="universities" studentId={null} title="University database" noun="university" sub="Shared reference list sent to students with mentor feedback. Always verify details on the official website."
    fields={UNI_FIELDS} cols={uniCols} search={(u) => `${u.university} ${u.programme} ${u.country}`} defaults={{}}
    filters={[]} />;
}
export function ScholarshipDatabase() {
  return <CrudPage<Scholarship> store="scholarships" studentId={null} title="Scholarship database" noun="scholarship" sub="Shared list sent to students with mentor feedback. The researched built-in library (records named in the Scholarships page) is included automatically; add any others here."
    fields={SCH_FIELDS} defaults={{ funding: 'partial' }} search={(s) => `${s.name} ${s.provider} ${s.country}`}
    cols={[{ key: 'name', label: 'Scholarship', render: (s) => <div><b>{s.name}</b>{s.demo && <> <Badge tone="warning">Demo</Badge></>}<div className="muted small">{s.provider}</div></div> }, { key: 'country', label: 'Country' }, { key: 'funding', label: 'Funding', render: (s) => <Badge tone={s.funding === 'full' ? 'success' : 'info'}>{s.funding}</Badge> }, { key: 'deadline', label: 'Deadline', render: (s) => (s.deadline ? `${fmtDate(s.deadline)} (${relDays(s.deadline)})` : '—'), sort: (s) => s.deadline || 'z' }]} />;
}

export function ShortlistPage({ sid, mode }: PP) {
  const { data, loading } = useLive(async () => ({ unis: await list<University>('universities', { studentId: sid, includeGlobal: true }), sl: await list<Shortlist>('universityShortlists', { studentId: sid }) }), [sid]);
  const [adding, setAdding] = useState(false); const [own, setOwn] = useState(false);
  if (loading && !data) return <Loading />;
  const { unis, sl } = data!; const ro = mode === 'admin';
  const cats = ['ambitious', 'target', 'safe'] as const;
  return (
    <>
      <PageHeader title="University shortlist" sub="Ambitious / target / safe are planning categories — not admission probabilities."
        actions={!ro && <><Button icon="plus" onClick={() => setOwn(true)}>Add my own university</Button><Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Shortlist from database</Button></>} />
      <div className="three-col">{cats.map((c) => (
        <Card key={c} title={c[0].toUpperCase() + c.slice(1)} sub={`${sl.filter((s) => s.category === c).length} programmes`}>
          {sl.filter((s) => s.category === c).map((s) => { const u = unis.find((x) => x.id === s.universityId); if (!u) return null; return (
            <div key={s.id} className="sl-item"><div className="grow"><b>{u.university}</b><div className="muted small">{u.programme} · {u.country}</div>{u.deadline && <div className="small">Deadline {fmtDate(u.deadline)} · {relDays(u.deadline)}</div>}</div>
              {!ro && <div className="col gap-xs"><select value={s.category} aria-label="Category" onChange={async (e: any) => save('universityShortlists', { id: s.id, category: e.target.value })}>{cats.map((x) => <option key={x}>{x}</option>)}</select>
                <Button size="sm" variant="ghost" icon="trash" aria-label="Remove" onClick={async () => { if (await confirmDialog({ title: 'Remove from shortlist?', confirmText: 'Remove' })) await remove('universityShortlists', s.id); }} /></div>}</div>); })}
          {!sl.some((s) => s.category === c) && <p className="muted small">None yet.</p>}
        </Card>))}</div>
      <Card title="All universities available to you"><DataTable rows={unis} cols={uniCols} search={(u) => `${u.university} ${u.programme} ${u.country}`} actions={ro ? undefined : (u) => sl.some((s) => s.universityId === u.id) ? <Badge tone="success">Shortlisted</Badge> : <Button size="sm" onClick={async () => { await save('universityShortlists', { studentId: sid, universityId: u.id, category: 'target' }); toast('Added as target'); }}>Shortlist</Button>} /></Card>
      {adding && <FormModal title="Shortlist a programme" initial={{ category: 'target' }} onClose={() => setAdding(false)}
        fields={[{ key: 'universityId', label: 'University / programme', type: 'select', required: true, options: unis.filter((u) => !sl.some((s) => s.universityId === u.id)).map((u) => ({ value: u.id, label: `${u.university} — ${u.programme}` })) }, { key: 'category', label: 'Category', type: 'select', required: true, options: ['ambitious', 'target', 'safe'] }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
        onSubmit={async (v) => { await save('universityShortlists', { ...v, studentId: sid }); await logActivity('University shortlisted', '', sid); toast('Shortlisted'); }} />}
      {own && <FormModal title="Add a university" fields={UNI_FIELDS} initial={{}} wide onClose={() => setOwn(false)} onSubmit={async (v) => { const u = await save<University>('universities', { ...v, studentId: sid }); await save('universityShortlists', { studentId: sid, universityId: u.id, category: 'target' }); toast('Added to your list and shortlist'); }} />}
    </>
  );
}

export function ScholarshipsPage({ sid, mode }: PP) {
  const { data, loading } = useLive(async () => ({ sch: await list<Scholarship>('scholarships', { studentId: sid, includeGlobal: true }), apps: await list<ScholarshipApp>('scholarshipApplications', { studentId: sid }) }), [sid]);
  const [own, setOwn] = useState(false); const [edit, setEdit] = useState<ScholarshipApp | null>(null);
  if (loading && !data) return <Loading />;
  const { sch, apps } = data!; const ro = mode === 'admin';
  const appOf = (s: Scholarship) => apps.find((a) => a.scholarshipId === s.id);
  return (
    <>
      <PageHeader title="Scholarships" sub="Track opportunities, deadlines, documents and results." actions={!ro && <Button variant="primary" icon="plus" onClick={() => setOwn(true)}>Add scholarship</Button>} />
      <Card>
        <DataTable rows={sch} search={(s) => `${s.name} ${s.provider} ${s.country}`} initialSort={{ key: 'deadline', dir: 1 }}
          filters={[{ key: 'tr', label: 'Tracking', options: [{ value: 'yes', label: 'Tracked' }, { value: 'no', label: 'Not tracked' }], test: (s, v) => (v === 'yes') === !!appOf(s) }, { key: 'f', label: 'Funding', options: [{ value: 'full', label: 'Full' }, { value: 'partial', label: 'Partial' }], test: (s, v) => s.funding === v }]}
          cols={[
            { key: 'name', label: 'Scholarship', render: (s) => <div><b>{s.name}</b>{s.demo && <> <Badge tone="warning">Demo</Badge></>}<div className="muted small">{s.provider} · {s.country || '—'}</div></div> },
            { key: 'funding', label: 'Funding', render: (s) => <Badge tone={s.funding === 'full' ? 'success' : 'info'}>{s.funding}{s.amount ? ` · ${s.amount}` : ''}</Badge>, hideSm: true },
            { key: 'deadline', label: 'Deadline', sort: (s) => s.deadline || 'z', render: (s) => (s.deadline ? <span className={s.deadline < today() ? 'muted' : daysBetween(today(), s.deadline) <= 14 ? 'warn-t' : ''}>{fmtDate(s.deadline)} · {relDays(s.deadline)}</span> : '—') },
            { key: 'status', label: 'My status', render: (s) => (appOf(s) ? <StatusBadge s={appOf(s)!.status} /> : <span className="muted small">Not tracked</span>), sort: (s) => appOf(s)?.status || '' },
            { key: 'documents', label: 'Documents', hideSm: true },
          ]}
          actions={ro ? undefined : (s) => appOf(s) ? <Button size="sm" icon="edit" onClick={() => setEdit(appOf(s)!)}>Update</Button> : <Button size="sm" variant="primary" onClick={async () => { await save('scholarshipApplications', { studentId: sid, scholarshipId: s.id, status: 'researching' }); await logActivity('Scholarship tracked', s.name, sid); toast('Tracking'); }}>Track</Button>} />
      </Card>
      {own && <FormModal title="Add scholarship" fields={SCH_FIELDS} initial={{ funding: 'partial' }} wide onClose={() => setOwn(false)} onSubmit={async (v) => { const s = await save<Scholarship>('scholarships', { ...v, studentId: sid }); await save('scholarshipApplications', { studentId: sid, scholarshipId: s.id, status: 'researching' }); toast('Scholarship added & tracked'); }} />}
      {edit && <FormModal title="Scholarship application" initial={edit} onClose={() => setEdit(null)} onSubmit={async (v) => { await save('scholarshipApplications', v); await logActivity('Scholarship status', v.status, sid); toast('Updated'); }}
        fields={[{ key: 'status', label: 'Status', type: 'select', required: true, options: ['researching', 'preparing', 'submitted', 'interview', 'awarded', 'rejected', 'withdrawn'] }, { key: 'result', label: 'Result / amount awarded' }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
        extra={<div className="row mb"><Button size="sm" variant="ghost" icon="trash" onClick={async () => { await remove('scholarshipApplications', edit.id); setEdit(null); }}>Stop tracking</Button></div>} />}
    </>
  );
}

export function ApplicationsPage({ sid, mode }: PP) {
  const { data } = useLive(() => list<University>('universities', { studentId: sid, includeGlobal: true }), [sid]);
  const unis = data || [];
  return <CrudPage<UniApp> store="universityApplications" studentId={sid} title="Applications" noun="application" readOnly={mode === 'admin'}
    sub="Each application's document checklist, submission, interview and results. Admission results are tracked separately from preparation."
    defaults={{ checklist: { cv: false, sop: false, lor: false, transcript: false, testScores: false }, submitted: false, interview: 'none', admissionResult: 'pending' } as Partial<UniApp>}
    fields={[
      { key: 'universityId', label: 'From database (optional)', type: 'select', options: unis.map((u) => ({ value: u.id, label: `${u.university} — ${u.programme}` })) },
      { key: 'university', label: 'University', required: true }, { key: 'programme', label: 'Programme', required: true }, { key: 'intake', label: 'Intake', required: true }, { key: 'deadline', label: 'Application deadline', type: 'date' },
      { key: 'ck_cv', label: 'CV ready', type: 'checkbox' }, { key: 'ck_sop', label: 'SOP ready', type: 'checkbox' }, { key: 'ck_lor', label: 'LORs received', type: 'checkbox' }, { key: 'ck_transcript', label: 'Transcript ready', type: 'checkbox' }, { key: 'ck_testScores', label: 'Test scores sent', type: 'checkbox' },
      { key: 'submitted', label: 'Application submitted', type: 'checkbox' }, { key: 'interview', label: 'Interview', type: 'select', options: ['none', 'invited', 'done'], required: true },
      { key: 'admissionResult', label: 'Admission result', type: 'select', options: ['pending', 'admit', 'reject', 'waitlist'], required: true }, { key: 'scholarshipResult', label: 'Scholarship result' }, { key: 'notes', label: 'Notes', type: 'textarea' },
    ]}
    transform={(v) => { const { ck_cv, ck_sop, ck_lor, ck_transcript, ck_testScores, ...rest } = v; const u = unis.find((x) => x.id === v.universityId); return { ...rest, universityId: v.universityId || null, university: v.university || u?.university, checklist: { cv: !!ck_cv, sop: !!ck_sop, lor: !!ck_lor, transcript: !!ck_transcript, testScores: !!ck_testScores } }; }}
    search={(a) => `${a.university} ${a.programme}`}
    filters={[{ key: 'r', label: 'Result', options: ['pending', 'admit', 'reject', 'waitlist'].map((x) => ({ value: x, label: x })), test: (a, v) => a.admissionResult === v }]}
    cols={[
      { key: 'university', label: 'Application', render: (a) => <div><b>{a.university}</b><div className="muted small">{a.programme} · {a.intake}</div></div> },
      { key: 'deadline', label: 'Deadline', render: (a) => (a.deadline ? `${fmtDate(a.deadline)} · ${relDays(a.deadline)}` : '—'), sort: (a) => a.deadline || 'z' },
      { key: 'ready', label: 'Documents', render: (a) => <div className="pa"><Progress value={appReadiness(a)} /><span className="small">{Object.entries(a.checklist).filter(([, x]) => x).length}/5</span></div>, sort: (a) => appReadiness(a) },
      { key: 'submitted', label: 'Submitted', render: (a) => (a.submitted ? <Badge tone="success">Yes</Badge> : <Badge>No</Badge>) },
      { key: 'admissionResult', label: 'Result', render: (a) => <StatusBadge s={a.admissionResult} /> },
    ]}
    toForm={(r) => ({ ...r, ...Object.fromEntries(Object.entries((r as UniApp).checklist || {}).map(([k, x]) => ['ck_' + k, x])) })}
    validate={(v) => (v.submitted && !(v.ck_cv && v.ck_sop) ? 'Mark CV and SOP ready before marking the application submitted.' : null)}
  />;
}

export function DocumentsPage({ sid, mode }: PP) {
  const { data, loading } = useLive(() => list<DocumentRec>('documents', { studentId: sid }), [sid]);
  const [edit, setEdit] = useState<Partial<DocumentRec> | null>(null);
  const [file, setFile] = useState<File | null>(null);
  if (loading && !data) return <Loading />;
  const docs = data!; const ro = mode === 'admin';
  const s = getSession()!;
  const totalMB = docs.reduce((a, d) => a + (d.fileSize || 0), 0) / 1048576;
  const fields: FieldDef[] = [
    { key: 'title', label: 'Document title', required: true }, { key: 'category', label: 'Category', type: 'select', options: DOC_CATEGORIES, required: true },
    { key: 'uploadDate', label: 'Upload date', type: 'date', required: true }, { key: 'expiryDate', label: 'Expiry date', type: 'date' },
    { key: 'verification', label: 'Verification status', type: 'select', options: [{ value: 'unverified', label: 'Unverified' }, { value: 'self_checked', label: 'Self-checked' }, { value: 'mentor_verified', label: 'Mentor verified' }], required: true },
    { key: 'relatedUniversity', label: 'Related university' }, { key: 'relatedScholarship', label: 'Related scholarship' }, { key: 'notes', label: 'Notes', type: 'textarea' },
  ];
  const submit = async (v: Record<string, any>) => {
    const st = await getSettings();
    let filePart = {};
    if (file) {
      if (file.size > st.maxFileMB * 1048576) throw new Error(`File is ${(file.size / 1048576).toFixed(1)} MB — the limit is ${st.maxFileMB} MB (change it in Settings).`);
      const enc = await encryptBytes(s.dek, new Uint8Array(await file.arrayBuffer()));
      filePart = { fileName: file.name, fileType: file.type, fileSize: file.size, fileEnc: enc };
    }
    await save('documents', { ...v, ...filePart, studentId: sid });
    await logActivity('Document saved', v.title, sid); setFile(null); toast('Document saved');
  };
  const open = async (d: DocumentRec) => {
    try { const bytes = await decryptBytes(s.dek, d.fileEnc!); download(d.fileName || d.title, bytes as Uint8Array<ArrayBuffer>, d.fileType || 'application/octet-stream'); }
    catch { toast('This file cannot be decrypted with the current key (password was reset by the administrator).', 'err'); }
  };
  return (
    <>
      <PageHeader title="Documents" sub="Checklist and private vault. Files are encrypted on this device with your personal key and never leave it in progress packages." actions={!ro && <Button variant="primary" icon="upload" onClick={() => setEdit({ uploadDate: today(), category: 'Transcript', verification: 'unverified' })}>Add document</Button>} />
      {ro && <Alert>You see document metadata only. File contents stay encrypted on the student's device.</Alert>}
      {docs.some((d) => d.expiryDate && daysBetween(today(), d.expiryDate) < 180) && <Alert tone="warning">Some documents expire within 6 months: {docs.filter((d) => d.expiryDate && daysBetween(today(), d.expiryDate) < 180).map((d) => d.title).join(', ')}.</Alert>}
      <Card sub={`${docs.filter((d) => d.fileEnc).length} encrypted files · ${totalMB.toFixed(1)} MB used`}>
        <DataTable rows={docs} search={(d) => d.title + d.category} filters={[{ key: 'c', label: 'Category', options: DOC_CATEGORIES.map((c) => ({ value: c, label: c })), test: (d, v) => d.category === v }, { key: 'v', label: 'Verification', options: ['unverified', 'self_checked', 'mentor_verified'].map((x) => ({ value: x, label: x.replace('_', ' ') })), test: (d, v) => d.verification === v }]}
          cols={[
            { key: 'title', label: 'Document', render: (d) => <div><b>{d.title}</b><div className="muted small">{d.category}{d.fileName ? ` · ${d.fileName} (${((d.fileSize || 0) / 1024).toFixed(0)} KB)` : ' · checklist only'}</div></div> },
            { key: 'uploadDate', label: 'Uploaded', render: (d) => fmtDate(d.uploadDate) },
            { key: 'expiryDate', label: 'Expires', render: (d) => (d.expiryDate ? `${fmtDate(d.expiryDate)}` : '—'), hideSm: true },
            { key: 'verification', label: 'Verification', render: (d) => <StatusBadge s={d.verification === 'mentor_verified' ? 'mentor_verified' : d.verification === 'self_checked' ? 'student_reported' : 'not_reported'} /> },
            { key: 'rel', label: 'Related', render: (d) => [d.relatedUniversity, d.relatedScholarship].filter(Boolean).join(' · ') || '—', hideSm: true },
          ]}
          actions={(d) => <>{!ro && d.fileEnc && <Button size="sm" icon="download" onClick={() => open(d)} aria-label="Open file" />}{!ro && <><Button size="sm" variant="ghost" icon="edit" aria-label="Edit" onClick={() => setEdit(d)} /><Button size="sm" variant="ghost" icon="trash" aria-label="Delete" onClick={async () => { if (await confirmDialog({ title: 'Delete document?', body: 'The encrypted file is removed from this device.', danger: true, confirmText: 'Delete' })) { await save('documents', { id: d.id, fileEnc: null }); await remove('documents', d.id); } }} /></>}</>}
          empty={<Empty icon="file" title="No documents">Add transcripts, passport, CV, SOP, LORs, test results and more.</Empty>} />
      </Card>
      {edit && <FormModal title={edit.id ? 'Edit document' : 'Add document'} fields={fields} initial={edit} onSubmit={submit} onClose={() => { setEdit(null); setFile(null); }} wide
        extra={<label className="field full"><span>File (optional, encrypted at rest){edit.fileName ? ` — current: ${edit.fileName}` : ''}</span><input type="file" onChange={(e: any) => setFile(e.target.files?.[0] || null)} /></label>} />}
    </>
  );
}

export function ResourcesPage({ sid, mode }: PP) {
  return <CrudPage<Resource> store="studyResources" studentId={sid} title="Study resources" noun="resource" readOnly={mode === 'admin'} defaults={{ status: 'to_read', category: 'Reading' }}
    sub="Your own library of books, courses and links. Links open only when you click them."
    fields={[{ key: 'title', label: 'Title', required: true }, { key: 'category', label: 'Category', type: 'select', options: catOpts, required: true }, { key: 'url', label: 'Link', type: 'url', placeholder: 'https://' }, { key: 'status', label: 'Status', type: 'select', options: [{ value: 'to_read', label: 'To do' }, { value: 'in_progress', label: 'In progress' }, { value: 'done', label: 'Done' }], required: true }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
    search={(r) => r.title + r.category} filters={[{ key: 's', label: 'Status', options: [{ value: 'to_read', label: 'To do' }, { value: 'in_progress', label: 'In progress' }, { value: 'done', label: 'Done' }], test: (r, v) => r.status === v }]}
    cols={[{ key: 'title', label: 'Resource', render: (r) => <div><b>{r.title}</b><div className="muted small">{r.notes}</div></div> }, { key: 'category', label: 'Category' }, { key: 'status', label: 'Status', render: (r) => <StatusBadge s={r.status === 'to_read' ? 'pending' : r.status === 'done' ? 'completed' : 'in_progress'} /> }, { key: 'url', label: 'Link', render: (r) => (r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">Open</a> : '—') }]} />;
}
