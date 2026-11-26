// Analytics & risk engine — every number is computed from stored records, nothing is hard-coded.
import { roadmapProgress } from './roadmap';
import { list, type RiskConfig } from './repo';
import type {
  ActivityLog, DocumentRec, Evidence, Exam, Goal, ImportHistory, MentorReview, Milestone, MockTest, Roadmap, Scholarship,
  ScholarshipApp, Session, StudentProfile, Task, UniApp, Shortlist, ExamTopic,
} from './types';
import { NON_STUDY } from './types';
import { addDays, ageDays, daysBetween, rangeDays, sum, today, toMin } from './util';

export interface StudentData {
  sid: string; profile?: StudentProfile; tasks: Task[]; sessions: Session[]; goals: Goal[]; roadmaps: Roadmap[]; milestones: Milestone[];
  exams: Exam[]; topics: ExamTopic[]; mocks: MockTest[]; apps: UniApp[]; schApps: ScholarshipApp[]; scholarships: Scholarship[]; docs: DocumentRec[];
  evidence: Evidence[]; reviews: MentorReview[]; activity: ActivityLog[]; shortlists: Shortlist[]; imports: ImportHistory[];
}

export async function loadStudentData(sid: string): Promise<StudentData> {
  const o = { studentId: sid };
  const [profiles, tasks, sessions, goals, roadmaps, milestones, exams, topics, mocks, apps, schApps, scholarships, docs, evidence, reviews, activity, shortlists, imports] = await Promise.all([
    list<StudentProfile>('studentProfiles', o), list<Task>('tasks', o), list<Session>('scheduleSessions', o), list<Goal>('goals', o),
    list<Roadmap>('roadmaps', o), list<Milestone>('roadmapMilestones', o), list<Exam>('examinations', o), list<ExamTopic>('examTopics', o), list<MockTest>('mockTests', o),
    list<UniApp>('universityApplications', o), list<ScholarshipApp>('scholarshipApplications', o), list<Scholarship>('scholarships', { studentId: sid, includeGlobal: true }),
    list<DocumentRec>('documents', o), list<Evidence>('milestoneEvidence', o), list<MentorReview>('mentorReviews', o), list<ActivityLog>('activityLogs', o),
    list<Shortlist>('universityShortlists', o), list<ImportHistory>('importHistory', o),
  ]);
  return { sid, profile: profiles[0], tasks, sessions, goals, roadmaps, milestones, exams, topics, mocks, apps, schApps, scholarships, docs, evidence, reviews, activity, shortlists, imports };
}

/** Pending / in-progress targets whose deadline has passed count as missed. */
export function effectiveStatus(t: Task, now = today()): Task['status'] {
  if ((t.status === 'pending' || t.status === 'in_progress') && (t.deadline || t.date) < now) return 'missed';
  return t.status;
}
export function effectiveSessionStatus(s: Session, now = today()): Session['status'] {
  if (s.status === 'planned' && s.date < now) return 'missed';
  return s.status;
}
export function sessionPlannedMin(s: Session) { return Math.max(0, toMin(s.end) - toMin(s.start)); }
export function sessionActualMin(s: Session) {
  if (s.status === 'cancelled' || s.status === 'missed' || s.status === 'planned') return 0;
  if (s.actualStart && s.actualEnd) return Math.max(0, toMin(s.actualEnd) - toMin(s.actualStart));
  if (s.status === 'partial') return sessionPlannedMin(s) * (s.completionPct ?? 50) / 100;
  return sessionPlannedMin(s);
}
/** completion credit 0..1 for a target */
export function taskCredit(t: Task, now = today()) {
  const st = effectiveStatus(t, now);
  if (st === 'completed') return 1;
  if (st === 'partial') return (t.completionPct ?? (t.plannedMinutes ? Math.min(100, (t.actualMinutes / t.plannedMinutes) * 100) : 50)) / 100;
  return 0;
}

export interface PeriodStats {
  from: string; to: string; targets: number; completed: number; partial: number; missed: number; cancelled: number; pending: number;
  completionPct: number; plannedMin: number; actualMin: number; studyMin: number; sessionsPlanned: number; sessionsDone: number;
  sessionCompletionPct: number; consistencyPct: number; activeDays: number;
  daily: { date: string; studyMin: number; completed: number; missed: number; planned: number; plannedMin: number; actualMin: number }[];
}
export function periodStats(d: Pick<StudentData, 'tasks' | 'sessions'>, from: string, to: string, now = today()): PeriodStats {
  const inR = (x: string) => x >= from && x <= to;
  const tasks = d.tasks.filter((t) => inR(t.date) && t.period === 'daily');
  const sessions = d.sessions.filter((s) => inR(s.date));
  const counted = tasks.filter((t) => t.status !== 'cancelled' && t.status !== 'rescheduled');
  const st = (t: Task) => effectiveStatus(t, now);
  const completed = counted.filter((t) => st(t) === 'completed').length;
  const partial = counted.filter((t) => st(t) === 'partial').length;
  const missed = counted.filter((t) => st(t) === 'missed').length;
  const pending = counted.filter((t) => ['pending', 'in_progress'].includes(st(t))).length;
  const due = counted.filter((t) => (t.deadline || t.date) < now || ['completed', 'partial', 'missed'].includes(st(t)));
  const completionPct = due.length ? (sum(due.map((t) => taskCredit(t, now))) / due.length) * 100 : 0;
  const studyS = sessions.filter((s) => !NON_STUDY.includes(s.category));
  const pastS = studyS.filter((s) => s.date <= now && s.status !== 'cancelled');
  const sessionsDone = pastS.filter((s) => ['completed', 'partial'].includes(effectiveSessionStatus(s, now))).length;
  const days = rangeDays(from, to > now ? now : to);
  const daily = rangeDays(from, to).map((date) => {
    const dt = tasks.filter((t) => t.date === date && t.status !== 'cancelled' && t.status !== 'rescheduled');
    return {
      date, planned: dt.length,
      completed: dt.filter((t) => st(t) === 'completed').length, missed: dt.filter((t) => st(t) === 'missed').length,
      studyMin: sum(studyS.filter((s) => s.date === date).map(sessionActualMin)),
      plannedMin: sum(dt.map((t) => t.plannedMinutes || 0)), actualMin: sum(dt.map((t) => t.actualMinutes || 0)),
    };
  });
  const activeDays = daily.filter((x) => x.date <= now && (x.studyMin > 0 || x.completed > 0)).length;
  return {
    from, to, targets: counted.length, completed, partial, missed, pending, cancelled: tasks.filter((t) => t.status === 'cancelled').length,
    completionPct, plannedMin: sum(counted.map((t) => t.plannedMinutes || 0)), actualMin: sum(counted.map((t) => t.actualMinutes || 0)),
    studyMin: sum(studyS.map(sessionActualMin)), sessionsPlanned: pastS.length, sessionsDone,
    sessionCompletionPct: pastS.length ? (sessionsDone / pastS.length) * 100 : 0,
    consistencyPct: days.length ? (activeDays / days.length) * 100 : 0, activeDays, daily,
  };
}

export function examSummary(e: Exam, mocks: MockTest[]) {
  const ms = mocks.filter((m) => m.examId === e.id).sort((a, b) => a.date.localeCompare(b.date));
  const latest = ms[ms.length - 1];
  const best = ms.reduce<MockTest | undefined>((b, m) => (!b || m.total > b.total ? m : b), undefined);
  const span = e.targetScore - e.scoreMin;
  const pctOfTarget = latest && span > 0 ? Math.max(0, Math.min(100, ((latest.total - e.scoreMin) / span) * 100)) : 0;
  return { mocks: ms, latest, best, pctOfTarget, gap: latest ? e.targetScore - latest.total : null };
}

export function appReadiness(a: UniApp) {
  const c = a.checklist; const vals = [c.cv, c.sop, c.lor, c.transcript, c.testScores];
  return (vals.filter(Boolean).length / vals.length) * 100;
}

export function goalProgress(g: Goal, all: Goal[], tasks: Task[], depth = 0): number {
  if (g.status === 'achieved') return 100;
  if (g.manualProgress != null) return g.manualProgress;
  const kids = all.filter((x) => x.parentId === g.id && x.status !== 'dropped');
  const linked = tasks.filter((t) => t.goalId === g.id && t.status !== 'cancelled');
  const parts: number[] = [];
  if (depth < 6) kids.forEach((k) => parts.push(goalProgress(k, all, tasks, depth + 1)));
  linked.forEach((t) => parts.push(taskCredit(t) * 100));
  return parts.length ? sum(parts) / parts.length : 0;
}

export function lastReportedActivity(d: StudentData): string | null {
  const stamps: string[] = [];
  const push = (rows: { updatedAt: string; createdByRole?: string }[]) => rows.forEach((r) => { if (r.createdByRole !== 'admin') stamps.push(r.updatedAt); });
  push(d.tasks); push(d.sessions.filter((s) => s.status !== 'planned')); push(d.mocks); push(d.evidence); push(d.goals); push(d.apps);
  d.milestones.forEach((m) => { if (m.progress > 0) stamps.push(m.updatedAt); });
  return stamps.sort().pop() || null;
}

// ---------------- Risk detection ----------------
export interface RiskFlag { key: string; label: string; severity: 'low' | 'medium' | 'high' }
export interface Freshness { status: 'fresh' | 'stale' | 'never' | 'local'; lastImportAt: string | null; ageDays: number | null }
export function freshnessOf(d: StudentData, deviceMode: string | undefined, cfg: RiskConfig): Freshness {
  const last = d.imports.map((i) => i.createdAt).sort().pop() || null;
  if (!last) return { status: deviceMode === 'demo' ? 'local' : 'never', lastImportAt: null, ageDays: null };
  const age = ageDays(last)!;
  return { status: age > cfg.staleImportDays ? 'stale' : 'fresh', lastImportAt: last, ageDays: age };
}

export function assessRisk(d: StudentData, cfg: RiskConfig, fresh: Freshness, now = today()) {
  const flags: RiskFlag[] = [];
  const week = periodStats(d, addDays(now, -6), now, now);
  if (week.missed >= cfg.missedTargets7d) flags.push({ key: 'missed', label: `${week.missed} missed targets in 7 days`, severity: week.missed >= cfg.missedTargets7d * 2 ? 'high' : 'medium' });
  // Inactivity is only judged when the data is current; otherwise the problem is stale data, not the student.
  if (fresh.status === 'fresh' || fresh.status === 'local') {
    const last = lastReportedActivity(d);
    const idle = last ? ageDays(last)! : null;
    if (idle === null || idle >= cfg.inactivityDays) flags.push({ key: 'idle', label: idle === null ? 'No reported activity yet' : `No reported activity for ${idle} days`, severity: 'medium' });
  }
  const overdue = d.milestones.filter((m) => m.deadline && m.deadline < now && m.status !== 'completed');
  if (overdue.length) flags.push({ key: 'overdue', label: `${overdue.length} overdue milestone${overdue.length > 1 ? 's' : ''}`, severity: overdue.length >= 3 ? 'high' : 'medium' });
  for (const e of d.exams) {
    if (!e.examDate) continue;
    const dd = daysBetween(now, e.examDate);
    if (dd >= 0 && dd <= cfg.examWindowDays) {
      const s = examSummary(e, d.mocks);
      const behind = !s.latest || s.latest.total < e.targetScore;
      flags.push({ key: 'exam-' + e.id, label: `${e.name} in ${dd} days${behind ? ' — below target' : ''}`, severity: behind && dd <= 10 ? 'high' : behind ? 'medium' : 'low' });
    }
  }
  const dueApps = d.apps.filter((a) => !a.submitted && a.deadline && daysBetween(now, a.deadline) >= 0 && daysBetween(now, a.deadline) <= cfg.applicationWindowDays && appReadiness(a) < 100);
  if (dueApps.length) flags.push({ key: 'docs', label: `${dueApps.length} application${dueApps.length > 1 ? 's' : ''} due soon with incomplete documents`, severity: 'high' });
  const schDue = d.schApps.filter((sa) => {
    const sc = d.scholarships.find((x) => x.id === sa.scholarshipId);
    return sc?.deadline && ['researching', 'preparing'].includes(sa.status) && daysBetween(now, sc.deadline) >= 0 && daysBetween(now, sc.deadline) <= cfg.scholarshipWindowDays;
  });
  if (schDue.length) flags.push({ key: 'sch', label: `${schDue.length} scholarship deadline${schDue.length > 1 ? 's' : ''} approaching`, severity: 'medium' });
  const score = sum(flags.map((f) => (f.severity === 'high' ? 3 : f.severity === 'medium' ? 2 : 1)));
  const level: 'low' | 'medium' | 'high' = score >= 6 ? 'high' : score >= 3 ? 'medium' : 'low';
  return { level, flags, week };
}

export function studentOverview(d: StudentData, now = today()) {
  const primary = d.roadmaps.find((r) => r.primary) || d.roadmaps[0];
  const rmMs = primary ? d.milestones.filter((m) => m.roadmapId === primary.id) : [];
  const rp = roadmapProgress(rmMs);
  const todayS = periodStats(d, now, now, now);
  const week = periodStats(d, addDays(now, -6), now, now);
  const month = periodStats(d, addDays(now, -29), now, now);
  const totalStudy = sum(d.sessions.filter((s) => !NON_STUDY.includes(s.category)).map(sessionActualMin));
  const examPct = d.exams.length ? sum(d.exams.map((e) => examSummary(e, d.mocks).pctOfTarget)) / d.exams.length : 0;
  const currentStage = (() => {
    if (!primary) return '—';
    const pending = rmMs.filter((m) => m.status !== 'completed').sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''))[0];
    return pending ? pending.stageId : 'Complete';
  })();
  const deadlines = [
    ...d.exams.filter((e) => e.examDate && e.examDate >= now).map((e) => ({ date: e.examDate!, label: e.name + ' exam', kind: 'exam' })),
    ...d.apps.filter((a) => a.deadline && a.deadline >= now && !a.submitted).map((a) => ({ date: a.deadline!, label: `${a.university} application`, kind: 'application' })),
    ...d.schApps.map((sa) => ({ sa, sc: d.scholarships.find((x) => x.id === sa.scholarshipId) })).filter((x) => x.sc?.deadline && x.sc.deadline >= now && !['submitted', 'awarded', 'rejected', 'withdrawn'].includes(x.sa.status)).map((x) => ({ date: x.sc!.deadline!, label: x.sc!.name, kind: 'scholarship' })),
    ...d.milestones.filter((m) => m.deadline && m.deadline >= now && m.status !== 'completed').map((m) => ({ date: m.deadline!, label: m.title, kind: 'milestone' })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return { primary, rp, todayS, week, month, totalStudy, examPct, currentStageId: currentStage, deadlines };
}
