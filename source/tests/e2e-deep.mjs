import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
const BASE = 'http://localhost:4173/';
const R = []; const ok = (n, c, i = '') => { R.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? ' — ' + i : ''}`); };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const go = async (h) => { await p.goto(BASE + '#' + h); await p.waitForTimeout(600); };
const txt = () => p.locator('.content').innerText();
const login = async (id, pw) => { await p.goto(BASE); await p.waitForSelector('#login-id'); await p.fill('#login-id', id); await p.fill('#login-pw', pw); await p.click('[data-testid=login-submit]'); };
const out = async () => { await p.click('[data-testid=logout]'); await p.waitForSelector('#login-id'); };
const submit = async () => { await p.click('[data-testid=form-submit]'); await p.waitForTimeout(700); };
await p.goto(BASE); await p.click('[data-testid=setup-demo]'); await p.fill('#pw1', 'DeepPass2026'); await p.fill('#pw2', 'DeepPass2026'); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=pw-STU001]', { timeout: 90000 }); const spw = (await p.textContent('[data-testid=pw-STU001]')).trim(); const spw2 = (await p.textContent('[data-testid=pw-STU002]')).trim(); await p.click('[data-testid=setup-continue]');

// --- student flows
await login('STU001', spw); await p.waitForSelector('.shell');
// evidence
await go('/s/roadmap'); await p.locator('.ms', { hasNotText: 'Mentor verified' }).first().click(); await p.waitForTimeout(400);
const msTitle = (await p.locator('.modal-h h3').innerText()).trim();
await p.locator('.modal textarea').first().fill('Finished — notes in Documents'); await p.getByRole('button', { name: 'Submit evidence' }).click(); await p.waitForTimeout(600);
ok('Student submits milestone evidence', /Evidence submitted/.test(await p.locator('.modal').innerText()), msTitle);
await p.keyboard.press('Escape');
// kanban drag
await p.getByRole('button', { name: 'Kanban' }).click(); await p.waitForTimeout(300);
const card = p.locator('.kcol').nth(0).locator('.ms').first(); const cardT = (await card.locator('b').first().innerText()).trim();
await card.locator('select.ms-move').selectOption('completed'); await p.waitForTimeout(700);
ok('Kanban card moves to Completed (touch-friendly control)', (await p.locator('.kcol').nth(3).innerText()).includes(cardT), cardT);
// document upload + download roundtrip
writeFileSync('/tmp/sp-doc.txt', 'transcript bytes 12345');
await go('/s/documents'); await p.getByRole('button', { name: 'Add document' }).click();
await p.fill('#f_title', 'Test transcript'); await p.setInputFiles('.modal input[type=file]', '/tmp/sp-doc.txt'); await submit();
const row = p.locator('tr', { hasText: 'Test transcript' });
const [dl] = await Promise.all([p.waitForEvent('download'), row.getByRole('button', { name: 'Open file' }).click()]);
await dl.saveAs('/tmp/sp-doc-back.txt');
ok('Encrypted document upload → download returns same file', readFileSync('/tmp/sp-doc-back.txt', 'utf8') === 'transcript bytes 12345');
// journal
await go('/s/journal'); await p.getByRole('button', { name: 'New entry' }).click(); await p.fill('#f_title', 'Day one'); await p.fill('#f_body', 'Secret reflection text'); await submit();
ok('Journal entry saved and readable', /Secret reflection text/.test(await txt()));
// timetable template apply
await go('/s/calendar'); await p.getByRole('button', { name: 'Agenda' }).click(); await p.waitForTimeout(300); const before = await p.locator('.ag-row').count();
await go('/s/timetable'); await p.getByRole('button', { name: 'New template' }).click();
await p.locator('.slot-row input[aria-label=Start]').first().fill('05:00'); await p.locator('.slot-row input[aria-label=End]').first().fill('05:30'); await p.locator('.slot-row input[aria-label=Title]').first().fill('Early test block');
await p.locator('.slot-row select[aria-label=Weekday]').first().selectOption('1');
await p.getByRole('button', { name: 'Save template' }).click(); await p.waitForTimeout(500);
await p.getByRole('button', { name: 'Apply to dates…' }).first().click(); await submit();
const c = p.locator('[data-testid=dialog-confirm]'); if (await c.count()) { await c.click(); await p.waitForTimeout(600); }
await go('/s/timetable');
ok('Timetable template applies a recurring series', /Early test block/.test(await txt()));
// end series
await p.locator('tr', { hasText: 'Early test block' }).getByRole('button', { name: 'End' }).click(); await p.click('[data-testid=dialog-confirm]'); await p.waitForTimeout(800);
ok('Ending a series removes it from Recurring series', (await p.locator('tr', { hasText: 'Early test block' }).count()) === 0);
// goal cycle prevention
await go('/s/goals'); const g = p.locator('.goal-row', { hasText: 'Mathematics foundation' }); await g.getByRole('button', { name: 'Edit goal' }).click();
const opt = await p.locator('#f_dependsOn option', { hasText: 'Target' }).first().getAttribute('value'); await p.selectOption('#f_dependsOn', [opt]); await p.click('[data-testid=form-submit]'); await p.waitForTimeout(600);
ok('Circular goal dependency is blocked', /cycle/.test(await p.locator('.toasts').innerText()));
await p.keyboard.press('Escape');
// planner filters + search
await go('/s/planner'); await p.locator('.dt-bar input').fill('Error-log'); await p.waitForTimeout(300);
const rows = await p.locator('tbody tr').count(); ok('Planner search filters rows', rows >= 1 && rows <= 2, String(rows));
// change password
await go('/s/settings'); await p.locator('input[autocomplete=current-password]').fill(spw); await p.locator('input[autocomplete=new-password]').nth(0).fill('NewStudentPw2026'); await p.locator('input[autocomplete=new-password]').nth(1).fill('NewStudentPw2026');
await p.getByRole('button', { name: 'Change password' }).click(); await p.waitForSelector('[data-testid=recovery-code]', { timeout: 20000 }); await p.getByRole('button', { name: 'I have saved it' }).click();
await out(); await login('STU001', 'NewStudentPw2026'); await p.waitForSelector('.shell', { timeout: 20000 });
await go('/s/journal'); ok('Password change keeps encrypted journal readable', /Secret reflection text/.test(await txt()));
// backup → restore merge
await go('/s/settings'); await p.getByRole('button', { name: 'Everything (full)' }).last().click(); await p.getByRole('button', { name: 'JSON' }).last().click();
const [bk] = await Promise.all([p.waitForEvent('download'), p.locator('[data-testid=export-btn]').last().click()]); await bk.saveAs('/tmp/sp-backup.json');
await p.setInputFiles('input[aria-label="Backup file"]', '/tmp/sp-backup.json'); await p.waitForTimeout(300); await p.getByRole('button', { name: 'Validate backup' }).click(); await p.waitForTimeout(1500);
ok('Student backup validates and offers merge/replace', /Valid backup/.test(await txt()));
await out();

// --- admin flows
await login('ADMIN001', 'DeepPass2026'); await p.waitForSelector('.shell');
await go('/a/students'); await p.locator('tbody tr', { hasText: 'STU001' }).click(); await p.waitForTimeout(500);
const sid = p.url().split('#')[1].split('/')[3];
await go(`/a/students/${sid}/roadmap`); await p.locator('.ms', { hasText: msTitle }).first().click(); await p.waitForTimeout(300);
await p.click('[data-testid=approve]'); await p.waitForTimeout(600);
ok('Mentor approves evidence → Mentor verified', /Mentor verified/.test(await p.locator('.modal').innerText()));
await p.keyboard.press('Escape');
await go(`/a/students/${sid}/documents`); ok('Admin sees document metadata only (no file download)', /Test transcript/.test(await txt()) && (await p.locator('[aria-label="Open file"]').count()) === 0);
await go('/s/journal'); await p.waitForTimeout(300); ok('Admin cannot open student journal', !p.url().includes('/s/'));
// risk settings save
await go('/a/settings'); await p.fill('#f_missedTargets7d', '7'); await p.getByRole('button', { name: 'Save rules' }).click(); await p.waitForTimeout(500);
await go('/a/settings'); ok('Risk rule change persists', (await p.inputValue('#f_missedTargets7d')) === '7');
// comparison CSV
await go('/a/comparison'); const [cv] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'CSV' }).click()]); await cv.saveAs('/tmp/sp-cmp.csv');
ok('Comparison CSV export has 5 students', readFileSync('/tmp/sp-cmp.csv', 'utf8').trim().split('\n').length === 6);
// theme toggle
await p.getByRole('button', { name: 'Toggle light/dark theme' }).click(); await p.waitForTimeout(300);
ok('Light theme toggles', (await p.evaluate(() => document.documentElement.dataset.theme)) === 'light');
await go('/a/overview'); await p.waitForTimeout(1200); await p.screenshot({ path: 'tests/screenshots/15-light-overview.png' });
await out();
// lockout
for (let i = 0; i < 5; i++) { await p.fill('#login-id', 'STU002'); await p.fill('#login-pw', 'wrong-pass-' + i); await p.click('[data-testid=login-submit]'); await p.waitForTimeout(2500); }
await p.fill('#login-pw', spw2); await p.click('[data-testid=login-submit]'); await p.waitForTimeout(2500);
ok('Account locks after 5 failed attempts (even correct password refused)', /locked|Too many/.test(await p.locator('.alert-danger').innerText()));
ok('No page errors during deep tests', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\n${R.filter(Boolean).length}/${R.length} deep checks passed`); await b.close();
