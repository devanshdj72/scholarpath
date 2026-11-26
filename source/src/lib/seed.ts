// Device setup and clearly-labelled demo data.
import { createUser } from './auth';
import { randomBytes } from './crypto';
import { idbBulk, idbAll, type StoreName } from './db';
import { DEFAULT_SUCCESS_CONDITIONS, EXAM_PRESETS, ROADMAP_TEMPLATES, DOC_CATEGORIES } from './presets';
import { putSettings } from './repo';
import type { Base, RoadmapTemplate, TaskStatus } from './types';
import { addDays, fromMin, nowIso, toMin, today, uuid, weekStart } from './util';

type Op = { store: StoreName; value: unknown };

export async function seedTemplates(ops: Op[], demo = false) {
  const existing = await idbAll<RoadmapTemplate>('roadmapTemplates');
  const t = nowIso();
  const out: RoadmapTemplate[] = [];
  for (const tp of ROADMAP_TEMPLATES) {
    const found = existing.find((e) => e.name === tp.name);
    if (found) { out.push(found); continue; }
    const r = { ...tp, id: uuid(), createdAt: t, updatedAt: t, createdByRole: 'admin' as const, studentId: null, demo } as RoadmapTemplate;
    ops.push({ store: 'roadmapTemplates', value: r }); out.push(r);
  }
  return out;
}

export function demoPassword(): string {
  const a = 'abcdefghjkmnpqrstuvwxyz'; const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; const d = '23456789';
  const b = randomBytes(12);
  return A[b[0] % A.length] + [...b.slice(1, 7)].map((x) => a[x % a.length]).join('') + '-' + [...b.slice(7, 11)].map((x) => d[x % d.length]).join('') + A[b[11] % A.length];
}

export async function setupAdmin(name: string, password: string, mode: 'admin' | 'demo', loginId = 'ADMIN001') {
  const { user, recoveryCode } = await createUser({ loginId, role: 'admin', name, password, mustChange: false });
  const ops: Op[] = [];
  await seedTemplates(ops, false);
  await idbBulk(ops);
  await putSettings({ deviceMode: mode, setupComplete: mode === 'admin' });
  return { user, recoveryCode };
}

// ---------------- demo data ----------------
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const DEMO_STUDENTS = [
  { loginId: 'STU001', name: 'Aarav Mehta (Demo)', programme: 'MBA' as const, country: 'United Kingdom, Canada', intake: 'Fall 2027', diligence: 0.92, cgpa: '8.4/10' },
  { loginId: 'STU002', name: 'Diya Nair (Demo)', programme: 'MS' as const, country: 'Germany, Netherlands', intake: 'Winter 2027', diligence: 0.78, cgpa: '9.1/10' },
  { loginId: 'STU003', name: 'Kabir Singh (Demo)', programme: 'MBA' as const, country: 'United States', intake: 'Fall 2027', diligence: 0.55, cgpa: '7.2/10' },
  { loginId: 'STU004', name: 'Meera Iyer (Demo)', programme: 'MS' as const, country: 'Canada, Australia', intake: 'Fall 2027', diligence: 0.4, cgpa: '8.0/10' },
  { loginId: 'STU005', name: 'Rohan Das (Demo)', programme: 'Other PG' as const, country: 'Ireland, United Kingdom', intake: 'Spring 2028', diligence: 0.85, cgpa: '7.8/10' },
];

const DEMO_UNIS = [
  ['Northbridge University (Demo)', 'United Kingdom', 'London', 'MBA'], ['Lakeshore Institute of Technology (Demo)', 'Canada', 'Toronto', 'MS Computer Science'],
  ['Rhein Technical University (Demo)', 'Germany', 'Cologne', 'MS Data Science'], ['Pacific Crest Business School (Demo)', 'United States', 'Seattle', 'MBA'],
  ['Harbourview University (Demo)', 'Australia', 'Sydney', 'MS Engineering'], ['Liffey College (Demo)', 'Ireland', 'Dublin', 'MSc Management'],
];
const DEMO_SCH = [
  ['Global Leaders Scholarship (Demo)', 'Demo Foundation', 'United Kingdom', 'full', 45], ['STEM Futures Award (Demo)', 'Demo Trust', 'Canada', 'partial', 25],
  ['Women in Tech Grant (Demo)', 'Demo Association', 'Germany', 'partial', 12], ['Emerging Economies Fellowship (Demo)', 'Demo Council', 'Ireland', 'full', 70],
];

export async function setupDemo(adminName: string, adminPassword: string) {
  const admin = await setupAdmin(adminName, adminPassword, 'demo');
  const accounts: { loginId: string; name: string; password: string }[] = [];
  const t = nowIso(); const T = today();
  const ops: Op[] = [];
  const base = (studentId: string | null, role: 'admin' | 'student' = 'student'): Base => ({ id: uuid(), studentId, createdAt: t, updatedAt: t, createdBy: role === 'admin' ? admin.user.id : studentId || undefined, createdByRole: role, demo: true });
  const put = (store: StoreName, v: Record<string, unknown>) => { ops.push({ store, value: v }); return v as Record<string, unknown> & Base; };

  const unis = DEMO_UNIS.map(([university, country, city, programme], i) => put('universities', { ...base(null, 'admin'), university, country, city, programme, degree: programme.startsWith('MBA') ? 'MBA' : 'MS', duration: i % 2 ? '2 years' : '1 year', tuition: 'Demo value — verify officially', livingCosts: 'Demo value', englishRequirements: 'IELTS / TOEFL / PTE (demo)', examRequirements: programme === 'MBA' ? 'GMAT or GRE (demo)' : 'GRE optional (demo)', deadline: addDays(T, 25 + i * 18), scholarshipOptions: 'See scholarship tab', website: '', notes: 'Fictional demo record.' }));
  const schs = DEMO_SCH.map(([name, provider, country, funding, dd]) => put('scholarships', { ...base(null, 'admin'), name, provider, country, funding, amount: funding === 'full' ? 'Full tuition (demo)' : 'Partial (demo)', eligibility: 'Demo eligibility text', deadline: addDays(T, dd as number), documents: 'CV, SOP, transcript', url: '' }));

  const tmpl = await idbAll<RoadmapTemplate>('roadmapTemplates');
  for (let i = 0; i < DEMO_STUDENTS.length; i++) {
    const ds = DEMO_STUDENTS[i];
    const pw = demoPassword();
    const { user } = await createUser({ loginId: ds.loginId, role: 'student', name: ds.name, password: pw, mustChange: false, demo: true, createdBy: admin.user.id });
    accounts.push({ loginId: ds.loginId, name: ds.name, password: pw });
    const sid = user.id; const R = rng(1000 + i * 77); const d = ds.diligence;
    const B = () => base(sid);
    put('studentProfiles', { ...B(), fullName: ds.name, intendedProgramme: ds.programme, targetCountries: ds.country, targetIntake: ds.intake, undergradDegree: ds.programme === 'MBA' ? 'B.Com' : 'B.Tech Computer Science', cgpa: ds.cgpa, graduationYear: String(2022 + (i % 3)), backlogs: '0', workExperience: ds.programme === 'MBA' ? `${3 + i} years` : '1 year', budget: 'Demo budget', outcomes: {} });

    // goals with a dependency chain
    const g1 = put('goals', { ...B(), title: `Funded ${ds.programme} admission for ${ds.intake}`, level: 'career', specific: 'Admission with funding', measurement: 'Offer letter + funding letter', successCriteria: 'At least one funded offer', startDate: addDays(T, -120), deadline: addDays(T, 300), priority: 'critical', parentId: null, dependsOn: [], status: 'active' });
    const exName = ds.programme === 'MBA' ? 'GMAT Focus' : 'GRE General';
    const g2 = put('goals', { ...B(), title: 'Mathematics foundation', level: 'quarterly', specific: 'Finish arithmetic/algebra refresh', measurement: 'All topics ≥ 70% confidence', successCriteria: 'Topic tracker', startDate: addDays(T, -100), deadline: addDays(T, -20), priority: 'high', parentId: g1.id, dependsOn: [], status: d > 0.6 ? 'achieved' : 'active' });
    const g3 = put('goals', { ...B(), title: 'Quantitative aptitude', level: 'monthly', specific: 'Timed quant sets', measurement: 'Accuracy ≥ 75%', successCriteria: '3 sets ≥ 75%', startDate: addDays(T, -20), deadline: addDays(T, 20), priority: 'high', parentId: g1.id, dependsOn: [g2.id], status: 'active' });
    const g4 = put('goals', { ...B(), title: 'Full-length mock tests', level: 'monthly', specific: 'Weekly full mocks', measurement: '6 mocks', successCriteria: 'Trend upward', startDate: addDays(T, 0), deadline: addDays(T, 45), priority: 'high', parentId: g1.id, dependsOn: [g3.id], status: 'active' });
    put('goals', { ...B(), title: `Target ${exName} score`, level: 'quarterly', specific: `Reach target on ${exName}`, measurement: 'Official score', successCriteria: 'Score ≥ target', startDate: addDays(T, 0), deadline: addDays(T, 75), priority: 'critical', parentId: g1.id, dependsOn: [g4.id], status: 'active' });

    // roadmap from template
    const tp = tmpl.find((x) => x.programme === ds.programme) || tmpl[0];
    const start = addDays(T, -120);
    const rm = put('roadmaps', { ...B(), title: `${tp.name} roadmap`, source: 'template', templateId: tp.id, startDate: start, targetDate: addDays(start, 360), primary: true, successConditions: DEFAULT_SUCCESS_CONDITIONS.map((c) => ({ ...c, done: c.key === 'profile' && d > 0.7 })) });
    const msIds: string[] = [];
    tp.stages.forEach((sd, si) => {
      const st = put('roadmapStages', { ...B(), roadmapId: rm.id, order: si, name: sd.name, description: sd.description });
      let prev: string | null = null;
      sd.milestones.forEach((md) => {
        const dl = addDays(start, md.offsetDays);
        const past = dl < T; const near = dl < addDays(T, 30);
        const done = past && R() < d; const progress = done ? 100 : past ? Math.round(30 + R() * 50) : near ? Math.round(R() * 40) : 0;
        const ms = put('roadmapMilestones', { ...B(), roadmapId: rm.id, stageId: st.id, title: md.title, description: md.description, deadline: dl, priority: md.priority, dependsOn: prev ? [prev] : [], progress, status: done ? 'completed' : progress > 0 ? 'in_progress' : 'not_started', locked: false });
        prev = ms.id as string; msIds.push(ms.id as string);
        if (done && R() < 0.5) {
          const ev = put('milestoneEvidence', { ...B(), milestoneId: ms.id, text: 'Completed — notes and screenshots kept in Documents (demo).', link: '' });
          if (R() < 0.6) put('mentorReviews', { ...base(sid, 'admin'), createdAt: addDays(T, -2) + 'T10:00:00.000Z', targetType: 'milestone', targetId: ms.id, decision: 'approved', comment: 'Verified — good work (demo).' });
          void ev;
        }
      });
    });

    // mentor-created roadmap for one student (shows the new capability)
    if (i === 2) {
      const mr = put('roadmaps', { ...base(sid, 'admin'), title: 'Mentor plan: GMAT score recovery (6 weeks)', description: 'Created by the mentor after the last mock dip.', source: 'mentor', startDate: T, targetDate: addDays(T, 42), primary: false, successConditions: [] });
      ['Weeks 1–2 · Diagnose', 'Weeks 3–4 · Drill', 'Weeks 5–6 · Simulate'].forEach((n, si) => {
        const st = put('roadmapStages', { ...base(sid, 'admin'), roadmapId: mr.id, order: si, name: n });
        put('roadmapMilestones', { ...base(sid, 'admin'), roadmapId: mr.id, stageId: st.id, title: ['Error log for last 3 mocks', 'Two timed quant sets per day', 'Two full mocks under exam conditions'][si], deadline: addDays(T, 14 * (si + 1)), priority: 'high', dependsOn: [], progress: si === 0 ? 30 : 0, status: si === 0 ? 'in_progress' : 'not_started', locked: true });
      });
    }
    // student-created roadmap for one student
    if (i === 1) {
      const sr = put('roadmaps', { ...B(), title: 'My research portfolio plan', description: 'Self-created roadmap.', source: 'student', startDate: addDays(T, -10), targetDate: addDays(T, 80), primary: false, successConditions: [] });
      ['Literature review', 'Experiments', 'Write-up'].forEach((n, si) => {
        const st = put('roadmapStages', { ...B(), roadmapId: sr.id, order: si, name: n });
        put('roadmapMilestones', { ...B(), roadmapId: sr.id, stageId: st.id, title: ['Read 15 papers on topic', 'Run baseline experiments', 'Draft workshop paper'][si], deadline: addDays(T, 25 * (si + 1)), priority: 'medium', dependsOn: [], progress: si === 0 ? 60 : 0, status: si === 0 ? 'in_progress' : 'not_started' });
      });
    }

    // exams + topics + mocks
    const examKeys = ds.programme === 'MBA' ? ['GMAT Focus', 'IELTS Academic'] : ds.programme === 'MS' ? ['GRE General', i === 1 ? 'TOEFL iBT' : 'IELTS Academic'] : ['IELTS Academic'];
    examKeys.forEach((k, ei) => {
      const p = EXAM_PRESETS[k];
      const ex = put('examinations', { ...B(), name: p.name, preset: k, sections: p.sections, scoreMin: p.scoreMin, scoreMax: p.scoreMax, targetScore: p.defaultTarget, examDate: addDays(T, 18 + i * 9 + ei * 40), notes: '' });
      Object.entries(p.topics).forEach(([sec, tops]) => tops.forEach((tp2) => {
        const c = Math.round(Math.min(100, R() * 100 * d + 15));
        put('examTopics', { ...B(), examId: ex.id, section: sec, topic: tp2, status: c > 75 ? 'confident' : c > 45 ? 'practising' : c > 15 ? 'learning' : 'not_started', confidence: c, nextRevision: addDays(T, Math.round(R() * 10)) });
      }));
      const n = 4 + Math.round(R() * 2);
      for (let m = 0; m < n; m++) {
        const frac = 0.45 + (m / n) * 0.4 * d + R() * 0.08;
        const total = Math.round((p.scoreMin + (p.defaultTarget - p.scoreMin) * Math.min(1.05, frac + 0.25)) * (p.scoreMax <= 9 ? 2 : 1)) / (p.scoreMax <= 9 ? 2 : 1);
        const secScores: Record<string, number> = {};
        p.sections.forEach((s) => { secScores[s.name] = p.scoreMax <= 9 ? Math.round(Math.min(9, total + (R() - 0.5)) * 2) / 2 : Math.round(s.max * Math.min(1, frac + 0.3 + (R() - 0.5) * 0.1)); });
        put('mockTests', { ...B(), examId: ex.id, date: addDays(T, -60 + m * Math.floor(55 / n)), source: 'Practice platform (demo)', total, sectionScores: secScores, accuracy: Math.round(55 + frac * 40), minutes: 120 + Math.round(R() * 20), weakAreas: R() < 0.5 ? 'Data sufficiency' : 'Reading inference' });
      }
    });

    // timetable sessions (past 21 days, next 7) + daily targets
    const blocks = [
      { s: '06:30', e: '08:00', title: `${examKeys[0].split(' ')[0]} practice`, cat: examKeys[0].split(' ')[0] },
      { s: '18:30', e: '20:00', title: i % 2 ? 'Research reading' : 'Quant drills', cat: i % 2 ? 'Research' : 'Mathematics' },
      { s: '20:15', e: '20:45', title: 'Vocabulary & reading', cat: 'Reading' },
      { s: '17:30', e: '18:00', title: 'Walk', cat: 'Exercise' },
    ];
    for (let off = -21; off <= 7; off++) {
      const date = addDays(T, off);
      const wd = new Date(date + 'T12:00').getDay();
      blocks.forEach((b, bi) => {
        if (wd === 0 && bi === 1) return; // Sundays lighter
        let status = 'planned'; let actualStart: string | undefined; let actualEnd: string | undefined; let completionPct: number | undefined;
        if (off < 0 || (off === 0 && toMin(b.e) < 12 * 60)) {
          const r = R();
          if (r < d) { status = 'completed'; actualStart = fromMin(toMin(b.s) + Math.round(R() * 10)); actualEnd = b.e; }
          else if (r < d + 0.15) { status = 'partial'; completionPct = 50; actualStart = b.s; actualEnd = fromMin((toMin(b.s) + toMin(b.e)) / 2); }
          else if (r < d + 0.2) status = 'cancelled';
        }
        put('scheduleSessions', { ...B(), seriesId: null, title: b.title, date, start: b.s, end: b.e, category: b.cat, priority: bi === 0 ? 'high' : 'medium', reminderMin: 10, status, actualStart, actualEnd, completionPct });
      });
      if (off > 3) continue;
      const targets = [
        { title: `${examKeys[0].split(' ')[0]} timed set`, cat: examKeys[0].split(' ')[0], plan: 60, goal: g3.id },
        { title: off % 3 === 0 ? 'SOP draft paragraph' : 'Read one research article', cat: off % 3 === 0 ? 'SOP' : 'Reading', plan: 45, goal: null },
        { title: 'Error-log review', cat: 'Academic learning', plan: 30, goal: g4.id },
      ];
      targets.forEach((tg, ti) => {
        let status: TaskStatus = 'pending'; let actual = 0; let completionPct: number | undefined;
        if (off < 0) {
          const r = R();
          if (r < d) { status = 'completed'; actual = Math.round(tg.plan * (0.8 + R() * 0.4)); }
          else if (r < d + 0.15) { status = 'partial'; actual = Math.round(tg.plan * (0.3 + R() * 0.4)); completionPct = Math.round((actual / tg.plan) * 100); }
          else if (r < d + 0.2) status = 'cancelled';
          else status = 'pending'; // past + pending ⇒ counted as missed
        } else if (off === 0 && ti === 0) { status = 'in_progress'; actual = 20; }
        put('tasks', { ...B(), title: tg.title, category: tg.cat, priority: ti === 0 ? 'high' : 'medium', period: 'daily', date, deadline: date, plannedMinutes: tg.plan, actualMinutes: actual, goalId: tg.goal, status, completionPct, notes: '' });
      });
    }
    // weekly + monthly targets
    put('tasks', { ...B(), title: 'Two full-length mocks this week', category: examKeys[0].split(' ')[0], priority: 'high', period: 'weekly', date: weekStart(T), deadline: addDays(weekStart(T), 6), plannedMinutes: 300, actualMinutes: Math.round(150 * d), status: 'in_progress' });
    put('tasks', { ...B(), title: 'Finalise university shortlist', category: 'University research', priority: 'high', period: 'monthly', date: T.slice(0, 8) + '01', deadline: addDays(T.slice(0, 8) + '01', 27), plannedMinutes: 360, actualMinutes: Math.round(200 * d), status: 'in_progress' });
    // mentor-assigned mandatory target
    put('tasks', { ...base(sid, 'admin'), title: 'Submit SOP draft v1 to mentor', category: 'SOP', priority: 'critical', period: 'weekly', date: weekStart(T), deadline: addDays(T, 4), plannedMinutes: 180, actualMinutes: 0, status: 'pending', mandatory: true, notes: 'Assigned by mentor (demo).' });

    // shortlist, scholarships, applications
    const pick = unis.filter((u) => ds.programme === 'MBA' ? String(u.programme).includes('MBA') || u.country === 'Ireland' : !String(u.programme).includes('MBA'));
    pick.slice(0, 4).forEach((u, k) => put('universityShortlists', { ...B(), universityId: u.id, category: (['ambitious', 'target', 'target', 'safe'] as const)[k] }));
    pick.slice(0, 2).forEach((u, k) => put('universityApplications', { ...B(), universityId: u.id, university: u.university, programme: u.programme, intake: ds.intake, deadline: u.deadline, checklist: { cv: true, sop: d > 0.6 || k === 1, lor: d > 0.8, transcript: true, testScores: false }, submitted: false, interview: 'none', admissionResult: 'pending' }));
    schs.slice(i % 2, (i % 2) + 2).forEach((s, k) => put('scholarshipApplications', { ...B(), scholarshipId: s.id, status: k === 0 ? 'preparing' : 'researching' }));

    // documents (metadata only)
    ['Transcript', 'CV', 'Passport', 'Degree certificate', 'SOP'].forEach((c, k) => put('documents', { ...B(), title: `${c} (demo)`, category: DOC_CATEGORIES.includes(c) ? c : 'Other', uploadDate: addDays(T, -60 + k * 7), expiryDate: c === 'Passport' ? addDays(T, 900) : undefined, verification: k < 2 ? 'mentor_verified' : 'self_checked' }));
    put('mentorReviews', { ...base(sid, 'admin'), targetType: 'general', targetId: null, decision: 'comment', comment: d > 0.7 ? 'Strong consistency this month — keep the morning block (demo).' : 'Several missed targets — let\'s reduce the daily plan and protect the morning block (demo).' });
    put('activityLogs', { ...B(), actor: sid, action: 'Demo data created', detail: 'Labelled demo records' });
  }
  await idbBulk(ops);
  await putSettings({ deviceMode: 'demo', setupComplete: true });
  return { admin, accounts };
}
