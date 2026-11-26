// Open "Edit" on an existing record on every editable page and save unchanged: must close without errors.
import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/'; const R = [];
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE); await p.click('[data-testid=setup-demo]'); await p.fill('#pw1', 'EditPass2026'); await p.fill('#pw2', 'EditPass2026'); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=pw-STU001]', { timeout: 90000 }); const spw = (await p.textContent('[data-testid=pw-STU001]')).trim(); await p.click('[data-testid=setup-continue]');
const login = async (id, pw) => { await p.goto(BASE); await p.waitForSelector('#login-id'); await p.fill('#login-id', id); await p.fill('#login-pw', pw); await p.click('[data-testid=login-submit]'); await p.waitForSelector('.shell'); };
async function tryEdit(name, route, open) {
  await p.goto(BASE + '#' + route); await p.waitForTimeout(700);
  try { await open(); await p.waitForSelector('[data-testid=form-submit]', { timeout: 4000 }); } catch { console.log('SKIP ', name, '(no editable record)'); return; }
  await p.click('[data-testid=form-submit]'); await p.waitForTimeout(800);
  const still = await p.locator('[data-testid=form-submit]').count();
  const msg = still ? (await p.locator('.modal .err').allInnerTexts()).join(' | ') + ' ' + (await p.locator('.toast-err').allInnerTexts()).join(' | ') : '';
  R.push(!still); console.log(still ? 'FAIL ' : 'PASS ', name, msg);
  if (still) await p.keyboard.press('Escape');
}
const firstEdit = () => p.locator('[aria-label^="Edit"]').first().click();
await login('STU001', spw);
await tryEdit('goal (no parent)', '/s/goals', () => p.locator('.goal-row').first().getByRole('button', { name: 'Edit goal' }).click());
await tryEdit('goal (subgoal)', '/s/goals', () => p.locator('.goal-row').nth(1).getByRole('button', { name: 'Edit goal' }).click());
await tryEdit('daily target', '/s/planner', () => p.locator('tbody tr').first().getByRole('button', { name: 'Edit' }).click());
await tryEdit('mandatory target (mentor)', '/s/planner', async () => { await p.getByRole('tab', { name: 'Weekly' }).click(); await p.locator('tr', { hasText: 'Submit SOP' }).getByRole('button', { name: 'Edit' }).click(); });
await tryEdit('calendar session', '/s/calendar', async () => { await p.getByRole('button', { name: 'Agenda' }).click(); await p.waitForTimeout(300); await p.locator('.ag-row').first().getByRole('button', { name: 'Edit' }).click(); });
await tryEdit('roadmap milestone', '/s/roadmap', async () => { await p.locator('.ms').first().click(); await p.waitForTimeout(400); await p.locator('.modal-f button', { hasText: /Edit|Update progress/ }).click(); });
await tryEdit('roadmap details', '/s/roadmap', async () => { await p.waitForTimeout(400); await p.locator('.rm-head button', { hasText: 'Edit' }).click(); });
await tryEdit('exam', '/s/exams', () => p.getByRole('button', { name: 'Edit exam' }).click());
await tryEdit('exam topic', '/s/exams', () => p.locator('.topic').first().click());
await tryEdit('mock test', '/s/exams', async () => { await p.getByRole('tab', { name: /Mock tests/ }).click(); await p.locator('tbody tr').first().getByRole('button', { name: 'Edit' }).click(); });
await tryEdit('scholarship application', '/s/scholarships', () => p.getByRole('button', { name: 'Update' }).first().click());
await tryEdit('university application', '/s/applications', firstEdit);
await tryEdit('document', '/s/documents', firstEdit);
await tryEdit('profile-like resource', '/s/resources', async () => { await p.getByRole('button', { name: 'Add resource' }).click(); await p.fill('#f_title', 'Book'); await p.click('[data-testid=form-submit]'); await p.waitForTimeout(500); await firstEdit(); });
await tryEdit('journal', '/s/journal', async () => { await p.getByRole('button', { name: 'New entry' }).click(); await p.fill('#f_body', 'x'); await p.click('[data-testid=form-submit]'); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Edit entry' }).first().click(); });
await p.click('[data-testid=logout]');
await login('ADMIN001', 'EditPass2026');
await tryEdit('university database (admin)', '/a/universities', firstEdit);
await tryEdit('scholarship database (admin)', '/a/scholarships', firstEdit);
await tryEdit('admin edits student goal', '/a/goals', async () => { await p.waitForTimeout(600); await p.getByRole('button', { name: 'Goals' }).click(); await p.waitForTimeout(500); await p.locator('.goal-row').first().getByRole('button', { name: 'Edit goal' }).click(); });
console.log(`\n${R.filter(Boolean).length}/${R.length} edit forms save cleanly`, errs.length ? 'PAGE ERRORS: ' + errs.join(' | ') : '');
await b.close();
