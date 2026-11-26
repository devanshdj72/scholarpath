import { useEffect, useRef, useState } from 'react';
import { examSummary } from '../../lib/analytics';
import { EXAM_DISCLAIMER, EXAM_PRESETS } from '../../lib/presets';
import { list, logActivity, remove, save } from '../../lib/repo';
import type { Exam, ExamTopic, MockTest } from '../../lib/types';
import { daysBetween, fmtDate, relDays, today } from '../../lib/util';
import { Alert, Badge, Button, Card, confirmDialog, DataTable, Empty, FormModal, Loading, PageHeader, Progress, Stat, StatusBadge, Tabs, toast, toastError, useLive, type FieldDef } from '../../ui/components';
import { BarChart, LineChart } from '../../ui/charts';
import type { PP } from './common';
import { ExamGuidePanel } from './ExamGuide';
import { Seg } from '../../ui/components';

function useExams(sid: string) {
  return useLive(async () => ({ exams: await list<Exam>('examinations', { studentId: sid }), topics: await list<ExamTopic>('examTopics', { studentId: sid }), mocks: await list<MockTest>('mockTests', { studentId: sid }) }), [sid]);
}

async function addExam(sid: string, v: Record<string, any>) {
  const p = EXAM_PRESETS[v.preset];
  const ex = await save<Exam>('examinations', { studentId: sid, name: v.name || p.name, preset: v.preset, sections: p.sections, scoreMin: p.scoreMin, scoreMax: p.scoreMax, targetScore: Number(v.targetScore), examDate: v.examDate || undefined, notes: p.note || '' });
  for (const [sec, tops] of Object.entries(p.topics)) for (const t of tops) await save('examTopics', { studentId: sid, examId: ex.id, section: sec, topic: t, status: 'not_started', confidence: 0 });
  await logActivity('Exam added', ex.name, sid);
  return ex;
}

export function ExamsPage({ sid, mode }: PP) {
  const { data, loading } = useExams(sid);
  const [active, setActive] = useState<string>('');
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<'syllabus' | 'mocks' | 'weak' | 'revision'>('syllabus');
  const [topicEdit, setTopicEdit] = useState<Partial<ExamTopic> | null>(null);
  const [mockEdit, setMockEdit] = useState<Partial<MockTest> | null>(null);
  const [examEdit, setExamEdit] = useState<Exam | null>(null);
  const [view, setView] = useState<'mine' | 'guide'>('mine');
  const created = useRef<string | null>(null);
  useEffect(() => { if (data?.exams.length && !data.exams.some((e) => e.id === active) && active !== created.current) setActive(data.exams[0].id); }, [data, active]);
  if (loading && !data) return <Loading />;
  const { exams, topics, mocks } = data!;
  const ro = mode === 'admin';
  const ex = exams.find((e) => e.id === active);
  const sum = ex ? examSummary(ex, mocks) : null;
  const exTopics = ex ? topics.filter((t) => t.examId === ex.id) : [];
  const conf = exTopics.length ? exTopics.reduce((a, t) => a + t.confidence, 0) / exTopics.length : 0;
  const topicFields: FieldDef[] = [
    { key: 'section', label: 'Section', type: 'select', options: ex?.sections.map((s) => s.name) || [], required: true },
    { key: 'topic', label: 'Topic', required: true }, { key: 'subtopic', label: 'Subtopic' },
    { key: 'status', label: 'Status', type: 'select', options: ['not_started', 'learning', 'practising', 'confident'], required: true },
    { key: 'confidence', label: 'Confidence %', type: 'range', min: 0, max: 100, step: 5 },
    { key: 'nextRevision', label: 'Next revision', type: 'date' }, { key: 'resources', label: 'Resources', type: 'textarea' },
  ];
  const mockFields: FieldDef[] = ex ? [
    { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'source', label: 'Source / provider', required: true, placeholder: 'e.g. Official practice test 2' },
    { key: 'total', label: `Total score (${ex.scoreMin}–${ex.scoreMax})`, type: 'number', min: ex.scoreMin, max: ex.scoreMax, step: ex.scoreMax <= 9 ? 0.5 : 1, required: true },
    ...ex.sections.map((s) => ({ key: 'sec_' + s.name, label: `${s.name} (max ${s.max})`, type: 'number' as const, min: 0, max: s.max, step: s.max <= 9 ? 0.5 : 1 })),
    { key: 'accuracy', label: 'Accuracy %', type: 'number', min: 0, max: 100 }, { key: 'minutes', label: 'Time taken (min)', type: 'number', min: 0, max: 600 },
    { key: 'weakAreas', label: 'Weak areas', full: true }, { key: 'notes', label: 'Notes', type: 'textarea' },
  ] : [];
  const saveMock = async (v: Record<string, any>) => {
    const sectionScores: Record<string, number> = {};
    ex!.sections.forEach((s) => { const x = v['sec_' + s.name]; if (x !== '' && x != null) sectionScores[s.name] = Number(x); });
    const clean = Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('sec_')));
    await save('mockTests', { ...clean, studentId: sid, examId: ex!.id, total: Number(v.total), sectionScores, accuracy: v.accuracy === '' ? undefined : v.accuracy, minutes: v.minutes === '' ? undefined : v.minutes });
    await logActivity('Mock test recorded', `${ex!.name}: ${v.total}`, sid); toast('Mock test saved');
  };
  const weak = [...exTopics].sort((a, b) => a.confidence - b.confidence).slice(0, 8);
  const revision = exTopics.filter((t) => t.nextRevision).sort((a, b) => a.nextRevision!.localeCompare(b.nextRevision!));
  return (
    <>
      <PageHeader title="Examination preparation" sub="Only the exams your programmes need. Syllabus, topics, mocks, weak areas and revision." actions={!ro && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add exam</Button>} />
      <div className="mb"><Seg options={[{ id: 'mine', label: ro ? 'Student exams' : 'My exams' }, { id: 'guide', label: 'Exam guide' }]} value={view} onChange={setView} /></div>
      {view === 'guide' ? <ExamGuidePanel exams={exams} ro={ro} onAdd={async (preset) => { const e = await addExam(sid, { preset, targetScore: EXAM_PRESETS[preset].defaultTarget }); created.current = e.id; setActive(e.id); }} /> : <>
      <Alert>{EXAM_DISCLAIMER}</Alert>
      {!exams.length ? <Card><Empty icon="book" title="No exams added" action={<div className="row gap-s">{!ro && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add an exam</Button>}<Button onClick={() => setView('guide')}>Open the exam guide</Button></div>}>Start with the exam guide to see which tests are needed.</Empty></Card> : <>
        <Tabs tabs={exams.map((e) => ({ id: e.id, label: e.name }))} value={active} onChange={setActive} />
        {ex && sum && <>
          <div className="stats">
            <Stat icon="target" label="Target score" value={ex.targetScore} sub={`Scale ${ex.scoreMin}–${ex.scoreMax}`} />
            <Stat icon="trend" label="Latest mock" value={sum.latest?.total ?? '—'} sub={sum.gap != null ? (sum.gap <= 0 ? 'At or above target' : `${+sum.gap.toFixed(1)} below target`) : 'No mocks yet'} tone={sum.gap != null && sum.gap <= 0 ? 'success' : 'warning'} />
            <Stat icon="calendar" label="Exam date" value={ex.examDate ? fmtDate(ex.examDate) : 'Not set'} sub={ex.examDate ? (daysBetween(today(), ex.examDate) >= 0 ? `${daysBetween(today(), ex.examDate)} days left` : 'Taken') : undefined} tone="teal" />
            <Stat icon="book" label="Syllabus confidence" value={`${Math.round(conf)}%`} sub={`${exTopics.filter((t) => t.status === 'confident').length}/${exTopics.length} topics confident`} />
          </div>
          {ex.notes && <Alert tone="warning">{ex.notes}</Alert>}
          <div className="row gap-s mb">{!ro && <><Button size="sm" icon="edit" onClick={() => setExamEdit(ex)}>Edit exam</Button><Button size="sm" variant="ghost" icon="trash" onClick={async () => { if (await confirmDialog({ title: `Remove ${ex.name}?`, body: 'Topics and mock tests stay in history but the exam is hidden.', danger: true, confirmText: 'Remove' })) { await remove('examinations', ex.id); toast('Exam removed'); } }}>Remove</Button></>}</div>
          <Card title="Score progression"><LineChart ariaLabel={`${ex.name} mock scores`} labels={sum.mocks.map((m) => fmtDate(m.date))} series={[{ name: 'Total', values: sum.mocks.map((m) => m.total) }]} target={ex.targetScore} yMin={ex.scoreMin} yMax={ex.scoreMax} /></Card>
          <Tabs tabs={[{ id: 'syllabus', label: 'Syllabus', count: exTopics.length }, { id: 'mocks', label: 'Mock tests', count: sum.mocks.length }, { id: 'weak', label: 'Weak areas' }, { id: 'revision', label: 'Revision schedule', count: revision.length }]} value={tab} onChange={setTab} />
          {tab === 'syllabus' && <Card actions={!ro && <Button size="sm" icon="plus" onClick={() => setTopicEdit({ section: ex.sections[0]?.name, status: 'not_started', confidence: 0 })}>Topic</Button>}>
            {ex.sections.map((s) => { const ts = exTopics.filter((t) => t.section === s.name); const c = ts.length ? ts.reduce((a, t) => a + t.confidence, 0) / ts.length : 0; return (
              <div key={s.name} className="syl"><div className="row"><b className="grow">{s.name}</b><span className="mono small">{Math.round(c)}%</span></div><Progress value={c} />
                {ts.map((t) => <div key={t.id} className="topic" onClick={() => !ro && setTopicEdit(t)} tabIndex={0}><span className="grow">{t.topic}{t.subtopic ? ` · ${t.subtopic}` : ''}</span><StatusBadge s={t.status} /><span className="mono small w40">{t.confidence}%</span></div>)}
                {!ts.length && <p className="muted small">No topics — add your own.</p>}</div>); })}
          </Card>}
          {tab === 'mocks' && <Card actions={!ro && <Button size="sm" variant="primary" icon="plus" onClick={() => setMockEdit({ date: today(), source: '' })} data-testid="add-mock">Record mock</Button>}>
            {sum.mocks.length > 0 && <BarChart ariaLabel="Section scores of latest mocks" labels={ex.sections.map((s) => s.name)} series={sum.mocks.slice(-3).map((m) => ({ name: fmtDate(m.date), values: ex.sections.map((s) => m.sectionScores[s.name] ?? null) }))} height={180} />}
            <DataTable rows={sum.mocks} initialSort={{ key: 'date', dir: -1 }} cols={[
              { key: 'date', label: 'Date', render: (m) => fmtDate(m.date) }, { key: 'total', label: 'Total', render: (m) => <b>{m.total}</b>, sort: (m) => m.total },
              { key: 'sec', label: 'Sections', render: (m) => Object.entries(m.sectionScores).map(([k, v]) => `${k.split(' ')[0]} ${v}`).join(' · '), hideSm: true },
              { key: 'accuracy', label: 'Accuracy', render: (m) => (m.accuracy != null ? m.accuracy + '%' : '—') }, { key: 'minutes', label: 'Time', render: (m) => (m.minutes ? m.minutes + ' min' : '—'), hideSm: true },
              { key: 'weakAreas', label: 'Weak areas', hideSm: true },
            ]} actions={ro ? undefined : (m) => <><Button size="sm" variant="ghost" icon="edit" aria-label="Edit" onClick={() => setMockEdit({ ...m, ...Object.fromEntries(Object.entries(m.sectionScores).map(([k, v]) => ['sec_' + k, v])) })} /><Button size="sm" variant="ghost" icon="trash" aria-label="Delete" onClick={async () => { if (await confirmDialog({ title: 'Delete mock test?', danger: true, confirmText: 'Delete' })) await remove('mockTests', m.id); }} /></>} />
          </Card>}
          {tab === 'weak' && <Card sub="Lowest-confidence topics plus weak areas noted in your mocks.">
            {weak.map((t) => <div key={t.id} className="topic"><span className="grow">{t.section} · {t.topic}</span><Progress value={t.confidence} /><span className="mono small w40">{t.confidence}%</span></div>)}
            <h4 className="mt">From mock tests</h4>
            <div className="row gap-xs wrap">{[...new Set(sum.mocks.flatMap((m) => (m.weakAreas || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean)))].map((w) => <Badge key={w} tone="warning">{w}</Badge>)}{!sum.mocks.some((m) => m.weakAreas) && <span className="muted small">None recorded.</span>}</div>
          </Card>}
          {tab === 'revision' && <Card>{revision.length ? revision.map((t) => <div key={t.id} className="topic"><span className="mono small w100">{fmtDate(t.nextRevision)}</span><span className="grow">{t.section} · {t.topic}</span><Badge tone={t.nextRevision! < today() ? 'danger' : t.nextRevision === today() ? 'warning' : 'neutral'}>{relDays(t.nextRevision)}</Badge>
            {!ro && <Button size="sm" variant="ghost" onClick={async () => { const gap = t.confidence >= 75 ? 14 : t.confidence >= 45 ? 7 : 3; await save('examTopics', { id: t.id, nextRevision: new Date(Date.now() + gap * 864e5).toISOString().slice(0, 10), confidence: Math.min(100, t.confidence + 5) }); toast(`Revised — next in ${gap} days`); }}>Revised</Button>}</div>) : <Empty icon="calendar" title="No revisions scheduled">Set “Next revision” on topics. Marking a topic revised schedules the next one (3/7/14 days by confidence).</Empty>}</Card>}
        </>}
      </>}
      </>}
      {adding && <FormModal title="Add exam" initial={{ preset: 'GRE General', targetScore: EXAM_PRESETS['GRE General'].defaultTarget }} onClose={() => setAdding(false)}
        fields={[{ key: 'preset', label: 'Exam', type: 'select', options: Object.keys(EXAM_PRESETS), required: true }, { key: 'name', label: 'Display name (optional)' }, { key: 'targetScore', label: 'Target score', type: 'number', required: true }, { key: 'examDate', label: 'Exam date', type: 'date' }]}
        extra={<Alert>Syllabus topics are an editable starting list. Check each programme's real requirements — not every programme needs every exam.</Alert>}
        onSubmit={async (v) => { const p = EXAM_PRESETS[v.preset]; if (Number(v.targetScore) < p.scoreMin || Number(v.targetScore) > p.scoreMax) throw new Error(`Target must be between ${p.scoreMin} and ${p.scoreMax}.`); const e = await addExam(sid, v); created.current = e.id; setActive(e.id); toast('Exam added'); }} />}
      {examEdit && <FormModal title="Edit exam" initial={examEdit} onClose={() => setExamEdit(null)} onSubmit={async (v) => { await save('examinations', { id: v.id, name: v.name, targetScore: Number(v.targetScore), examDate: v.examDate, notes: v.notes }); toast('Saved'); }}
        fields={[{ key: 'name', label: 'Name', required: true }, { key: 'targetScore', label: 'Target score', type: 'number', min: examEdit.scoreMin, max: examEdit.scoreMax, required: true }, { key: 'examDate', label: 'Exam date', type: 'date' }, { key: 'notes', label: 'Notes', type: 'textarea' }]} />}
      {topicEdit && <FormModal title={topicEdit.id ? 'Edit topic' : 'Add topic'} fields={topicFields} initial={topicEdit} onClose={() => setTopicEdit(null)} extra={topicEdit.id ? <Button size="sm" variant="ghost" icon="trash" onClick={async () => { await remove('examTopics', topicEdit.id!); setTopicEdit(null); }}>Delete topic</Button> : undefined}
        onSubmit={async (v) => { await save('examTopics', { ...v, studentId: sid, examId: ex!.id, confidence: Number(v.confidence) || 0 }); toast('Topic saved'); }} />}
      {mockEdit && <FormModal title="Mock test" fields={mockFields} initial={mockEdit} onSubmit={saveMock} onClose={() => setMockEdit(null)} wide />}
    </>
  );
}

export function MocksPage({ sid, mode }: PP) {
  const { data, loading } = useExams(sid);
  if (loading && !data) return <Loading />;
  const { exams, mocks } = data!;
  return (
    <>
      <PageHeader title="Mock tests" sub="Every recorded mock across your exams. Add new results from Examination Preparation." actions={mode === 'student' && <Button icon="book" onClick={() => (location.hash = '#/s/exams')}>Go to exam workspace</Button>} />
      {exams.map((e) => { const s = examSummary(e, mocks); return (
        <Card key={e.id} title={e.name} sub={`Target ${e.targetScore} · best ${s.best?.total ?? '—'} · latest ${s.latest?.total ?? '—'}`}>
          {s.mocks.length ? <LineChart ariaLabel={`${e.name} progression`} labels={s.mocks.map((m) => fmtDate(m.date))} series={[{ name: 'Total', values: s.mocks.map((m) => m.total) }, { name: 'Accuracy %', values: s.mocks.map((m) => m.accuracy ?? null) }]} target={e.targetScore} height={200} /> : <Empty title="No mocks yet" />}
        </Card>); })}
      {!exams.length && <Card><Empty icon="book" title="No exams yet" /></Card>}
      {mocks.length > 0 && <Card title="All mock tests"><DataTable rows={mocks} initialSort={{ key: 'date', dir: -1 }} search={(m) => (exams.find((e) => e.id === m.examId)?.name || '') + m.source}
        filters={[{ key: 'ex', label: 'Exam', options: exams.map((e) => ({ value: e.id, label: e.name })), test: (m, v) => m.examId === v }]}
        cols={[{ key: 'date', label: 'Date', render: (m) => fmtDate(m.date) }, { key: 'exam', label: 'Exam', render: (m) => exams.find((e) => e.id === m.examId)?.name || '—' }, { key: 'total', label: 'Score', sort: (m) => m.total }, { key: 'accuracy', label: 'Accuracy', render: (m) => (m.accuracy != null ? m.accuracy + '%' : '—') }, { key: 'source', label: 'Source', hideSm: true }]} /></Card>}
    </>
  );
}
