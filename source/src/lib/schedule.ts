import { list, save } from './repo';
import type { RecurrenceRule, Series, Session } from './types';
import { addDays, addMonths, parseYmd, toMin } from './util';

export const MAX_OCCURRENCES = 400;
export function expandRule(r: RecurrenceRule): string[] {
  const out: string[] = []; let d = r.from; let guard = 0;
  if (r.until < r.from) return out;
  if (r.freq === 'monthly') { let k = 0; while (d <= r.until && out.length < MAX_OCCURRENCES) { out.push(d); d = addMonths(r.from, ++k); } return out; }
  while (d <= r.until && guard++ < 3660 && out.length < MAX_OCCURRENCES) {
    const wd = parseYmd(d).getDay();
    if (r.freq === 'daily') out.push(d);
    else if (r.freq === 'weekly' && (r.weekdays || []).includes(wd)) out.push(d);
    else if (r.freq === 'interval' && Math.round((parseYmd(d).getTime() - parseYmd(r.from).getTime()) / 86400000) % Math.max(1, r.interval || 1) === 0) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export function overlaps(a: Pick<Session, 'date' | 'start' | 'end' | 'id'>, all: Session[]): Session[] {
  const s = toMin(a.start), e = toMin(a.end);
  return all.filter((b) => b.id !== a.id && b.date === a.date && b.status !== 'cancelled' && !b.deletedAt && toMin(b.start) < e && toMin(b.end) > s);
}

/** Creates a recurring series and materialises its sessions (so each occurrence can be completed/moved independently). */
export async function createSeries(studentId: string, tpl: Series['template'], rule: RecurrenceRule) {
  const dates = expandRule(rule);
  const series = await save<Series>('schedules', { studentId, title: tpl.title, rule, template: tpl });
  for (const date of dates) await save<Session>('scheduleSessions', { ...tpl, studentId, date, seriesId: series.id, status: 'planned' });
  return { series, count: dates.length };
}

export async function seriesConflicts(studentId: string, tpl: { start: string; end: string }, dates: string[]) {
  const existing = await list<Session>('scheduleSessions', { studentId });
  return dates.filter((d) => overlaps({ id: '', date: d, start: tpl.start, end: tpl.end }, existing).length > 0);
}
