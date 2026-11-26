import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/';
const ADMIN_PW = 'RishitaAdmin2026';
const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
const go = async (h) => { await p.goto(BASE + '#' + h); await p.waitForTimeout(500); };
const login = async (id, pw) => { await p.goto(BASE); await p.waitForSelector('#login-id'); await p.fill('#login-id', id); await p.fill('#login-pw', pw); await p.click('[data-testid=login-submit]'); };
const submit = async () => { await p.click('[data-testid=form-submit]'); await p.waitForTimeout(600); };
// setup admin device
await p.goto(BASE); await p.click('[data-testid=setup-admin]');
await p.fill('#pw1', ADMIN_PW); await p.fill('#pw2', ADMIN_PW); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=setup-continue]', { timeout: 60000 }); const adminRec = await p.textContent('[data-testid=admin-recovery]'); await p.click('[data-testid=setup-continue]');
await login('ADMIN001', ADMIN_PW); await p.waitForSelector('.shell');
// create Rishita
await go('/a/students'); await p.getByRole('button', { name: 'New student account' }).click();
await p.fill('#f_name', 'Rishita Namdeo'); await p.fill('#f_password', 'MyPenguin23'); await submit();
await p.waitForSelector('text=Account created'); await p.getByRole('button', { name: 'Done' }).click();
// university DB (deferred MBA + MiM)
const unis = [['Harvard Business School','MBA (HBS 2+2 deferred)','United States','https://www.hbs.edu'],['Stanford GSB','MBA (Deferred Enrollment)','United States','https://www.gsb.stanford.edu'],['Wharton','MBA (Moelis Advance Access)','United States','https://www.wharton.upenn.edu'],['MIT Sloan','MBA (Early Admission)','United States','https://mitsloan.mit.edu'],['Chicago Booth','MBA (Booth Scholars)','United States','https://www.chicagobooth.edu'],['Kellogg','MBA (Future Leaders)','United States','https://www.kellogg.northwestern.edu'],['London Business School','Masters in Management','United Kingdom','https://www.london.edu'],['HEC Paris','Master in Management','France','https://www.hec.edu'],['University of Edinburgh','MSc Artificial Intelligence (backup)','United Kingdom','https://www.ed.ac.uk']];
await go('/a/universities');
for (const [u, prog, c, w] of unis) { await p.click('[data-testid=new-universities]'); await p.fill('#f_university', u); await p.fill('#f_programme', prog); await p.fill('#f_country', c); await p.fill('#f_website', w); await submit(); }
await p.click('[data-testid=logout]');
// Rishita: first login + password change (keep MyPenguin23)
await login('STU001', 'MyPenguin23'); await p.waitForSelector('#fc-old');
await p.fill('#fc-old', 'MyPenguin23'); await p.fill('#fc-new', 'MyPenguin23'); await p.fill('#fc-new2', 'MyPenguin23'); await p.getByRole('button', { name: 'Save password' }).click();
await p.waitForSelector('[data-testid=recovery-code]', { timeout: 20000 }); const stuRec = await p.textContent('[data-testid=recovery-code]'); await p.getByRole('button', { name: 'I have saved it' }).click();
await p.waitForSelector('.shell');
// profile
await go('/s/profile'); await p.waitForSelector('#f_fullName');
await p.fill('#f_fullName', 'Rishita Namdeo'); await p.selectOption('#f_intendedProgramme', 'MBA');
await p.fill('#f_programmeDetail', 'MBA abroad (deferred MBA route); backup: MS in AI/ML'); await p.fill('#f_targetCountries', 'USA, UK, France');
await p.fill('#f_targetIntake', 'Deferred MBA 2031–2033 (apply spring 2029)'); await p.fill('#f_undergradDegree', 'B.Tech in Artificial Intelligence & Machine Learning');
await p.fill('#f_graduationYear', '2029'); await p.fill('#f_extracurriculars', 'Painting and sketching (building a portfolio)');
await p.getByRole('button', { name: 'Save profile' }).click(); await p.waitForTimeout(600);
// roadmaps
const newRm = async (template, title, stages, start, target) => {
  await go('/s/roadmap'); await p.click('[data-testid=new-roadmap]');
  if (template) await p.locator('.modal select').first().selectOption({ label: template });
  else { await p.getByRole('button', { name: 'Build my own' }).click(); await p.locator('.modal textarea').nth(1).fill(stages); }
  await p.fill('[data-testid=roadmap-title]', title); if (start) { await p.locator('.modal input[type=date]').nth(0).fill(start); await p.locator('.modal input[type=date]').nth(1).fill(target); } await p.click('[data-testid=create-roadmap]'); await p.waitForTimeout(1200);
};
const tplLabel = async (name) => (await p.locator('.modal select option').allTextContents()).find((t) => t.startsWith(name));
await go('/s/roadmap'); await p.click('[data-testid=new-roadmap]'); const mba = await tplLabel('MBA abroad'); const ms = await tplLabel('MS abroad'); await p.keyboard.press('Escape');
await newRm(mba, 'MBA abroad — main path', null, '2028-08-01', '2029-07-31');
await newRm(null, 'Art portfolio 2026–2029', 'Foundations (Dec 2026 – Jun 2027)\nDevelop a style (Jul 2027 – Jun 2028)\nShow it (Jul 2028 onward)');
await newRm(ms, 'Backup: MS in AI/ML (Fall 2029)', null, '2028-04-01', '2029-08-31');
// art milestones
await go('/s/roadmap'); await p.getByRole('button', { name: /Art portfolio/ }).click(); await p.waitForTimeout(400);
const ms_ = [['Daily 20-min sketchbook habit', 0, '2027-03-31'], ['Finish a structured drawing course', 0, '2027-06-30'], ['Theme series of 8–10 paintings', 1, '2028-03-31'], ['Enter 2 art competitions or exhibitions', 1, '2028-06-30'], ['Portfolio website with 20+ pieces', 2, '2028-09-30'], ['Art + AI project (style transfer on own artwork)', 2, '2028-12-31']];
for (const [t, si, d] of ms_) { await p.getByRole('button', { name: 'Milestone', exact: true }).click(); await p.fill('#f_title', t); await p.selectOption('#f_stageId', { index: si }); await p.fill('#f_deadline', d); await submit(); }
// set main roadmap primary
await p.getByRole('button', { name: /MBA abroad — main path/ }).click(); await p.waitForTimeout(300);
const sm = p.getByRole('button', { name: 'Set as main' }); if (await sm.count()) { await sm.click(); await p.waitForTimeout(400); }
// goals
await go('/s/goals');
const goal = async (title, level, spec, meas, deadline, prio = 'high') => { await p.getByRole('button', { name: 'New goal' }).click(); await p.fill('#f_title', title); await p.selectOption('#f_level', level); await p.selectOption('#f_priority', prio); await p.fill('#f_specific', spec); await p.fill('#f_measurement', meas); await p.fill('#f_startDate', '2026-12-01'); await p.fill('#f_deadline', deadline); await submit(); };
await goal('Top MBA abroad (deferred admit, apply spring 2029)', 'career', 'Admit to a top deferred-MBA programme', 'Admission letter', '2029-07-31', 'critical');
await goal('CGPA 8.5+ every semester', 'academic', 'Keep CGPA at or above 8.5/10', 'Semester results', '2029-06-30');
await goal('Two leadership roles in college', 'annual', 'Lead a club / event with measurable results', 'Roles held + outcomes', '2028-06-30');
await goal('Business-impact internship', 'annual', 'Internship in product, consulting or analytics', 'Offer letter + project results', '2028-08-31');
await goal('GMAT Focus 675+', 'quarterly', 'Score 675 or higher', 'Official score report', '2029-01-31', 'critical');
await goal('Art portfolio of 20 pieces', 'annual', 'Public portfolio with 20 finished works', 'Portfolio link', '2028-09-30', 'medium');
// exams
await go('/s/exams');
const exam = async (preset, target, date) => { await p.getByRole('button', { name: /Add (exam|an exam)/ }).first().click(); await p.selectOption('#f_preset', preset); await p.fill('#f_targetScore', String(target)); await p.fill('#f_examDate', date); await submit(); };
await exam('GMAT Focus', 675, '2028-10-15'); await exam('IELTS Academic', 7.5, '2028-11-15');
// recurring weekly sessions
await go('/s/calendar');
const sess = async (title, cat, start, end, days) => { await p.click('[data-testid=new-session]'); await p.fill('#f_title', title); await p.selectOption('#f_category', cat); await p.fill('#f_date', '2026-12-01'); await p.fill('#f_start', start); await p.fill('#f_end', end); await p.selectOption('#f_repeat', 'weekly'); await p.selectOption('#f_weekdays', days); await p.fill('#f_until', '2027-06-30'); await submit(); const c = p.locator('[data-testid=dialog-confirm]'); if (await c.count()) { await c.click(); await p.waitForTimeout(800); } };
await sess('Quant practice (GMAT base)', 'Mathematics', '07:00', '08:00', ['1', '3', '5']);
await sess('Leadership / club work & projects', 'Personal development', '18:00', '20:00', ['2', '4']);
await sess('Business news & reading', 'Reading', '21:30', '21:50', ['0', '1', '2', '3', '4', '5', '6']);
await sess('Sketching', 'Custom', '20:30', '20:50', ['0', '1', '2', '3', '4', '5', '6']);
await sess('Painting session', 'Custom', '16:00', '18:00', ['0']);
await sess('Weekly review', 'Custom', '20:00', '20:30', ['0']);
await p.click('[data-testid=logout]');
// admin full backup (plain JSON so it opens without a passphrase)
await login('ADMIN001', ADMIN_PW); await p.waitForSelector('.shell');
await go('/a/backup'); await p.getByRole('button', { name: 'Everything (full)' }).click(); await p.getByRole('button', { name: 'JSON' }).click();
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=export-btn]')]);
await dl.saveAs('/home/claude/SCHOLARPATH-Rishita-setup.json');
console.log(JSON.stringify({ adminRec, stuRec }));
await b.close();
