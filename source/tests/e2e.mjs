// End-to-end acceptance tests (Playwright + Chromium). Run: node tests/serve.mjs & node tests/e2e.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:4173/';
const SHOTS = 'tests/screenshots'; mkdirSync(SHOTS, { recursive: true });
const results = []; const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond, info }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`); };
const ADMIN_PW = 'MentorPass2026!';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const external = []; const errors = [];
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE.replace(/\/$/, '')) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u); });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const go = async (hash) => { await page.goto(BASE + '#' + hash); await page.waitForTimeout(350); };
const text = () => page.locator('.content').innerText();
const login = async (id, pw) => {
  await page.goto(BASE); await page.waitForSelector('#login-id');
  await page.fill('#login-id', id); await page.fill('#login-pw', pw); await page.click('[data-testid=login-submit]');
  await page.waitForSelector('.shell', { timeout: 20000 });
};
const logout = async () => { await page.click('[data-testid=logout]'); await page.waitForSelector('#login-id'); };

// ---------- setup ----------
await page.goto(BASE);
await page.click('[data-testid=setup-demo]');
await page.fill('#pw1', ADMIN_PW); await page.fill('#pw2', ADMIN_PW);
await page.click('[data-testid=setup-submit]');
await page.waitForSelector('[data-testid=pw-STU005]', { timeout: 90000 });
const pw = {}; for (const i of [1, 2, 3, 4, 5]) pw['STU00' + i] = (await page.textContent(`[data-testid=pw-STU00${i}]`)).trim();
ok('Demo setup creates 5 student accounts with generated passwords', Object.values(pw).every((p) => p.length >= 10));
await page.screenshot({ path: `${SHOTS}/00-setup.png` });
await page.click('[data-testid=setup-continue]');

// ---------- admin ----------
await page.fill('#login-id', 'ADMIN001'); await page.fill('#login-pw', 'wrong-password-1');
await page.click('[data-testid=login-submit]'); await page.waitForSelector('.alert-danger');
ok('Wrong password is rejected with attempts warning', /attempt/.test(await page.innerText('.alert-danger')));
await login('ADMIN001', ADMIN_PW);
await page.waitForSelector('[data-testid=scard-STU005]', { timeout: 30000 });
ok('Admin overview shows five student cards', (await page.locator('.scard').count()) === 5);
ok('Overview shows data freshness (never implies real-time)', /Same-device data|Imported|No import/.test(await text()));
await page.screenshot({ path: `${SHOTS}/01-admin-overview.png`, fullPage: true });
const adminPages = ['overview', 'students', 'comparison', 'timetable', 'goals', 'roadmaps', 'exams', 'universities', 'scholarships', 'applications', 'reports', 'transfer', 'feedback', 'notifications', 'settings', 'backup', 'diagnostics'];
let broken = [];
for (const p of adminPages) { await go('/a/' + p); await page.waitForTimeout(500); const t = await text(); if (/Something went wrong|Page not found/.test(t) || t.trim().length < 20) broken.push(p); }
ok('All 16 admin pages + diagnostics render', !broken.length, broken.join(','));
await go('/a/comparison'); await page.waitForTimeout(800); await page.screenshot({ path: `${SHOTS}/02-admin-comparison.png`, fullPage: true });
// student detail tabs
await go('/a/students'); await page.locator('tbody tr', { hasText: 'STU001' }).click(); await page.waitForTimeout(800);
const detailUrl = page.url().split('#')[1];
const sid1 = detailUrl.split('/')[3];
broken = [];
for (const t of ['overview', 'profile', 'targets', 'timetable', 'roadmap', 'exams', 'universities', 'scholarships', 'applications', 'documents', 'mentor', 'activity', 'analytics']) { await go(`/a/students/${sid1}/${t}`); await page.waitForTimeout(400); if (/Something went wrong/.test(await text())) broken.push(t); }
ok('Individual student monitoring tabs A–P render', !broken.length, broken.join(','));
// admin creates mentor roadmap for STU001
await go(`/a/students/${sid1}/roadmap`); await page.waitForTimeout(500);
await page.click('[data-testid=new-roadmap]');
await page.getByRole('button', { name: 'Build a custom plan' }).click();
await page.fill('[data-testid=roadmap-title]', 'Mentor plan: SOP sprint');
await page.click('[data-testid=create-roadmap]'); await page.waitForTimeout(800);
ok('Mentor can create a roadmap for a student (Mentor-created)', /Mentor plan: SOP sprint/.test(await text()) && /Mentor-created/.test(await text()));
await page.screenshot({ path: `${SHOTS}/03-admin-mentor-roadmap.png`, fullPage: true });
// assign mandatory target
await go(`/a/students/${sid1}/targets`); await page.waitForTimeout(400);
await page.click('[data-testid=new-target]'); await page.fill('#f_title', 'Mandatory: LOR request emails'); await page.click('[data-testid=form-submit]'); await page.waitForTimeout(600);
ok('Admin assigns a mandatory target', /Mandatory: LOR request emails/.test(await text()));
await go('/a/overview');
await page.evaluate(() => (location.hash = '#/s/dashboard')); await page.waitForTimeout(500);
ok('Role guard: admin cannot open student routes', page.url().includes('#/a/'));
await logout();

// ---------- student STU002 ----------
await login('STU002', pw.STU002);
await go('/s/goals'); await page.getByRole('button', { name: 'New goal' }).click();
await page.fill('#f_title', 'STU002 private goal'); await page.fill('#f_specific', 'x'); await page.fill('#f_measurement', 'y');
await page.click('[data-testid=form-submit]'); await page.waitForTimeout(600);
ok('Student creates a goal', /STU002 private goal/.test(await text()));
await logout();

// ---------- student STU001 ----------
await login('STU001', pw.STU001);
await page.waitForTimeout(800);
await page.screenshot({ path: `${SHOTS}/04-student-dashboard.png`, fullPage: true });
await page.evaluate(() => (location.hash = '#/a/overview')); await page.waitForTimeout(500);
ok('Role guard: student cannot open admin routes', page.url().includes('#/s/'));
await go('/s/goals');
ok('Data isolation: STU001 cannot see STU002 records', !/STU002 private goal/.test(await text()));
const studentPages = ['dashboard', 'profile', 'goals', 'planner', 'calendar', 'timetable', 'roadmap', 'exams', 'mocks', 'universities', 'scholarships', 'applications', 'documents', 'resources', 'journal', 'analytics', 'reports', 'notifications', 'settings', 'diagnostics'];
broken = [];
for (const p of studentPages) { await go('/s/' + p); await page.waitForTimeout(450); const t = await text(); if (/Something went wrong|Page not found/.test(t) || t.trim().length < 20) broken.push(p); }
ok('All 19 student pages + diagnostics render', !broken.length, broken.join(','));
// mentor roadmap visible & protected
await go('/s/roadmap'); await page.waitForTimeout(500);
await page.getByRole('button', { name: /Mentor plan: SOP sprint/ }).click(); await page.waitForTimeout(300);
ok('Student sees mentor-created roadmap, structure locked', /Created by your mentor/.test(await text()) && (await page.getByRole('button', { name: 'Stage', exact: true }).count()) === 0);
// student self-created roadmap
await page.click('[data-testid=new-roadmap]'); await page.getByRole('button', { name: 'Build my own' }).click();
await page.fill('[data-testid=roadmap-title]', 'My IELTS 8.0 plan'); await page.click('[data-testid=create-roadmap]'); await page.waitForTimeout(800);
ok('Student creates own roadmap (Self-created, editable)', /My IELTS 8.0 plan/.test(await text()) && /Self-created/.test(await text()) && (await page.getByRole('button', { name: 'Milestone', exact: true }).count()) === 1);
await page.getByRole('button', { name: 'Milestone', exact: true }).click(); await page.fill('#f_title', 'Band 8 in two full mocks'); await page.click('[data-testid=form-submit]'); await page.waitForTimeout(500);
ok('Student adds milestone to own roadmap', /Band 8 in two full mocks/.test(await text()));
await page.screenshot({ path: `${SHOTS}/05-student-roadmap.png`, fullPage: true });
// mandatory target cannot be deleted
await go('/s/planner'); await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Weekly' }).click(); await page.waitForTimeout(300);
const row = page.locator('tr', { hasText: 'Submit SOP draft v1' });
await row.getByRole('button', { name: 'Delete' }).click(); await page.click('[data-testid=dialog-confirm]'); await page.waitForTimeout(500);
ok('Mandatory admin task is protected against removal', /cannot be removed/.test(await page.innerText('.toasts')) && (await page.locator('tr', { hasText: 'Submit SOP draft v1' }).count()) === 1);
// create a target and persist across reload
await page.getByRole('tab', { name: 'Daily' }).click();
await page.click('[data-testid=new-target]'); await page.fill('#f_title', 'Persistence check target'); await page.fill('#f_plannedMinutes', '120'); await page.fill('#f_actualMinutes', '75'); await page.selectOption('#f_status', 'partial');
await page.click('[data-testid=form-submit]'); await page.waitForTimeout(500);
ok('Planned vs actual recorded per target (120 → 75 min) and aggregated', /120→75m/.test(await text()) && /Difference: \d+ min/.test(await text()));
// calendar session + overlap
await go('/s/calendar'); await page.click('[data-testid=new-session]'); await page.fill('#f_title', 'Overlap test'); await page.fill('#f_start', '06:45'); await page.fill('#f_end', '07:30');
await page.click('[data-testid=form-submit]'); await page.waitForTimeout(400);
const overlapDlg = await page.locator('.modal', { hasText: 'Time conflict' }).count();
ok('Overlap detection warns on conflicting session', overlapDlg === 1);
if (overlapDlg) await page.click('[data-testid=dialog-confirm]');
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/06-student-calendar.png` });
// exam mock
await go('/s/exams'); await page.waitForTimeout(400); await page.getByRole('tab', { name: /Mock tests/ }).click();
await page.screenshot({ path: `${SHOTS}/07-student-exams.png`, fullPage: true });
// export encrypted progress package
await go('/s/reports'); await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Everything (full)' }).first().click();
await page.fill('[data-testid=export-pass]', 'transfer-pass-1');
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-testid=export-btn]')]);
const pkgPath = 'tests/out-' + dl.suggestedFilename(); await dl.saveAs(pkgPath);
ok('Student exports encrypted ZIP progress package', /\.spx$/.test(pkgPath), dl.suggestedFilename());
// persistence after full reload
await page.reload(); await page.waitForSelector('#login-id');
await login('STU001', pw.STU001); await go('/s/planner'); await page.waitForTimeout(500);
ok('Data survives reload / restart', /Persistence check target/.test(await text()));
await logout();

// ---------- admin import ----------
await login('ADMIN001', ADMIN_PW);
await go('/a/transfer'); await page.waitForTimeout(400);
await page.setInputFiles('[data-testid=import-file]', pkgPath); await page.waitForTimeout(300);
await page.fill('[data-testid=import-pass]', 'wrong-pass');
await page.click('[data-testid=import-verify]'); await page.waitForTimeout(3000);
ok('Wrong passphrase is rejected', /Wrong passphrase/.test(await text()));
await page.fill('[data-testid=import-pass]', 'transfer-pass-1');
await page.click('[data-testid=import-verify]'); await page.waitForSelector('text=Import preview', { timeout: 30000 });
const preview = await page.innerText('.modal');
ok('Import preview verifies integrity and identifies student', /Integrity verified/.test(preview) && /STU001/.test(preview));
ok('Same-device records are detected as duplicates (unchanged)', Number(await page.textContent('[data-testid=dup-count]')) > 50, await page.textContent('[data-testid=dup-count]'));
await page.screenshot({ path: `${SHOTS}/08-import-preview.png` });
await page.click('[data-testid=import-confirm]'); await page.waitForTimeout(1000);
await page.setInputFiles('[data-testid=import-file]', []); await page.setInputFiles('[data-testid=import-file]', pkgPath); await page.waitForTimeout(300); await page.fill('[data-testid=import-pass]', 'transfer-pass-1');
await page.click('[data-testid=import-verify]'); await page.waitForSelector('text=Import preview', { timeout: 30000 });
ok('Re-import of the same package flagged as duplicate', /imported before/.test(await page.innerText('.modal')));
await page.keyboard.press('Escape');
// approve evidence flow exists
await go(`/a/students/${sid1}/overview`); await page.waitForTimeout(500);
ok('Student card shows import freshness after import', /Imported today/.test(await text()));
await go('/a/diagnostics'); await page.waitForTimeout(800);
await page.screenshot({ path: `${SHOTS}/09-diagnostics.png`, fullPage: true });

// ---------- offline ----------
await page.evaluate(async () => { await navigator.serviceWorker.ready; });
await page.waitForTimeout(1500);
await ctx.setOffline(true);
await page.reload(); await page.waitForSelector('#login-id', { timeout: 15000 });
ok('App loads offline after first visit (service worker)', true);
await login('ADMIN001', ADMIN_PW); await go('/a/overview'); await page.waitForSelector('.scard', { timeout: 30000 });
ok('Admin dashboard works offline', (await page.locator('.scard').count()) === 5);
ok('Offline indicator shown', /Offline/.test(await page.innerText('[data-testid=net-status]')));
await ctx.setOffline(false);

// ---------- mobile ----------
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const mp = await m.newPage();
await mp.goto(BASE); await mp.waitForTimeout(500);
// separate context = separate storage → shows setup screen
await mp.screenshot({ path: `${SHOTS}/10-mobile-setup.png` });
await m.close();

ok('No external network requests during the run', external.length === 0, external.slice(0, 3).join(', '));
ok('No uncaught page errors', errors.filter((e) => !/favicon|Failed to load resource/.test(e)).length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
