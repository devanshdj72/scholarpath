// Cross-device flow: separate admin device and student device (separate browser storage).
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173/';
const results = []; const ok = (n, c, i = '') => { results.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch();
const A = await (await browser.newContext({ acceptDownloads: true, viewport: { width: 1300, height: 900 } })).newPage();
const S = await (await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 } })).newPage();
const txt = (p) => p.locator('.content').innerText();
const login = async (p, id, pw) => { await p.goto(BASE); await p.waitForSelector('#login-id'); await p.fill('#login-id', id); await p.fill('#login-pw', pw); await p.click('[data-testid=login-submit]'); };

// admin device
await A.goto(BASE); await A.click('[data-testid=setup-admin]');
await A.fill('#pw1', 'AdminDevice2026'); await A.fill('#pw2', 'AdminDevice2026'); await A.click('[data-testid=setup-submit]');
await A.waitForSelector('[data-testid=setup-continue]', { timeout: 60000 }); await A.click('[data-testid=setup-continue]');
await login(A, 'ADMIN001', 'AdminDevice2026'); await A.waitForSelector('.shell');
await A.goto(BASE + '#/a/students'); await A.getByRole('button', { name: 'New student account' }).click();
await A.fill('#f_name', 'Ananya Rao'); const temp = await A.inputValue('#f_password'); await A.click('[data-testid=form-submit]');
await A.waitForSelector('text=Account created', { timeout: 30000 }); await A.getByRole('button', { name: 'Done' }).click();
ok('Admin device creates STU001 with temporary password', !!temp);
await A.goto(BASE + '#/a/transfer'); await A.waitForTimeout(600);
const passes = A.locator('[data-testid=export-pass]'); await passes.nth(1).fill('onboard-pass-1');
const [d1] = await Promise.all([A.waitForEvent('download'), A.locator('[data-testid=export-btn]').nth(1).click()]);
const onboard = 'tests/out-onboard.spx'; await d1.saveAs(onboard);
ok('Onboarding package exported', true, d1.suggestedFilename());

// student device
await S.goto(BASE); await S.getByText('Student device').click();
await S.setInputFiles('input[type=file]', onboard); await S.waitForTimeout(400); await S.fill('#pp', 'onboard-pass-1');
await S.getByRole('button', { name: 'Verify & import' }).click(); await S.waitForSelector('#login-id', { timeout: 30000 });
await login(S, 'STU001', temp); await S.waitForSelector('#fc-old', { timeout: 20000 });
await S.fill('#fc-old', temp); await S.fill('#fc-new', 'MyOwnPass2026'); await S.fill('#fc-new2', 'MyOwnPass2026'); await S.getByRole('button', { name: 'Save password' }).click();
await S.waitForSelector('[data-testid=recovery-code]', { timeout: 20000 }); await S.getByRole('button', { name: 'I have saved it' }).click();
await S.waitForSelector('.shell', { timeout: 20000 });
ok('Student device set up from onboarding package; forced password change', true);
await S.goto(BASE + '#/s/planner'); await S.click('[data-testid=new-target]'); await S.fill('#f_title', 'Cross-device target'); await S.click('[data-testid=form-submit]'); await S.waitForTimeout(500);
await S.goto(BASE + '#/s/goals'); await S.getByRole('button', { name: 'New goal' }).click(); await S.fill('#f_title', 'Student goal v1'); await S.fill('#f_specific', 'x'); await S.fill('#f_measurement', 'y'); await S.click('[data-testid=form-submit]'); await S.waitForTimeout(500);
await S.goto(BASE + '#/s/roadmap'); await S.click('[data-testid=new-roadmap]'); await S.getByRole('button', { name: 'Build my own' }).click();
await S.fill('[data-testid=roadmap-title]', 'Ananya self plan'); await S.click('[data-testid=create-roadmap]'); await S.waitForTimeout(600);
await S.goto(BASE + '#/s/reports'); await S.waitForTimeout(400); await S.fill('[data-testid=export-pass]', 'progress-pass-1');
const [d2] = await Promise.all([S.waitForEvent('download'), S.click('[data-testid=export-btn]')]);
const prog = 'tests/out-progress.spx'; await d2.saveAs(prog);
await S.screenshot({ path: 'tests/screenshots/11-mobile-student-reports.png' });

// admin imports
await A.goto(BASE + '#/a/transfer'); await A.waitForTimeout(400);
await A.setInputFiles('[data-testid=import-file]', prog); await A.waitForTimeout(300); await A.fill('[data-testid=import-pass]', 'progress-pass-1');
await A.click('[data-testid=import-verify]'); await A.waitForSelector('text=Import preview', { timeout: 30000 });
const btn = await A.innerText('[data-testid=import-confirm]');
ok('Admin preview shows new records from student device', /Import \d+ records/.test(btn), btn);
await A.click('[data-testid=import-confirm]'); await A.waitForTimeout(1200);
await A.goto(BASE + '#/a/overview'); await A.waitForSelector('.scard', { timeout: 20000 });
ok('Admin overview shows imported timestamp', /Imported today/.test(await txt(A)));
await A.locator('.scard').first().click(); await A.waitForTimeout(600);
const sidUrl = A.url().split('#')[1].split('/')[3];
await A.goto(BASE + `#/a/students/${sidUrl}/targets`); await A.waitForTimeout(600);
ok('Imported target visible to admin', /Cross-device target/.test(await txt(A)));
await A.goto(BASE + `#/a/students/${sidUrl}/roadmap`); await A.waitForTimeout(600);
ok('Student self-created roadmap visible to admin', /Ananya self plan/.test(await txt(A)) && /Self-created/.test(await txt(A)));
await A.goto(BASE + `#/a/students/${sidUrl}/targets`); await A.waitForTimeout(400); await A.getByRole('button', { name: 'Goals' }).click(); await A.waitForTimeout(400);
await A.locator('.goal-row', { hasText: 'Student goal v1' }).getByRole('button', { name: 'Edit goal' }).click(); await A.fill('#f_title', 'Student goal v2 (mentor edit)'); await A.click('[data-testid=form-submit]'); await A.waitForTimeout(600); console.log('ADMIN after edit has v2:', /Student goal v2/.test(await txt(A)), '| toasts:', await A.locator('.toasts').innerText());
await A.goto(BASE + `#/a/students/${sidUrl}/roadmap`); await A.waitForTimeout(500);
// mentor roadmap + feedback back to student
await A.click('[data-testid=new-roadmap]'); await A.getByRole('button', { name: 'Build a custom plan' }).click();
await A.fill('[data-testid=roadmap-title]', 'Mentor plan for Ananya'); await A.click('[data-testid=create-roadmap]'); await A.waitForTimeout(700);
await A.goto(BASE + '#/a/transfer'); await A.waitForTimeout(500); await A.locator('[data-testid=export-pass]').nth(0).fill('feedback-pass-1');
const [d3] = await Promise.all([A.waitForEvent('download'), A.locator('[data-testid=export-btn]').nth(0).click()]);
const fb = 'tests/out-feedback.spx'; await d3.saveAs(fb);
await S.goto(BASE + '#/s/reports'); await S.waitForTimeout(400);
await S.setInputFiles('[data-testid=import-file]', fb); await S.waitForTimeout(300); await S.fill('[data-testid=import-pass]', 'feedback-pass-1');
await S.click('[data-testid=import-verify]'); await S.waitForSelector('text=Import preview', { timeout: 30000 }); await S.click('[data-testid=import-confirm]'); await S.waitForTimeout(1000);
await S.goto(BASE + '#/s/roadmap'); await S.waitForTimeout(700);
ok('Mentor-created roadmap arrives on student device', /Mentor plan for Ananya/.test(await txt(S)));
await S.goto(BASE + '#/s/goals'); await S.waitForTimeout(500); ok('Mentor edit of a student-owned goal reaches the student', /Student goal v2 \(mentor edit\)/.test(await txt(S)));
// wrong-student guard: student device tries to import its own progress package as feedback
await S.goto(BASE + '#/s/reports'); await S.waitForTimeout(300);
await S.setInputFiles('[data-testid=import-file]', prog); await S.waitForTimeout(300); await S.fill('[data-testid=import-pass]', 'progress-pass-1'); await S.click('[data-testid=import-verify]'); await S.waitForTimeout(2500);
ok('Wrong package type rejected', /imports mentor-feedback/.test(await txt(S)));
await S.screenshot({ path: 'tests/screenshots/12-mobile-student-roadmap.png' });
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} cross-device checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
