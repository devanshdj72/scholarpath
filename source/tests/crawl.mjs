// Exploratory crawler: every page, every visible button; records crashes, console errors, dead buttons.
import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/';
import { appendFileSync, writeFileSync } from 'node:fs';
const PART = process.argv[2] || 'admin'; const OUT = `/tmp/crawl-${PART}.txt`; writeFileSync(OUT, '');
const issues = []; const add = (w, m) => { if (!issues.some((i) => i.w === w && i.m === m)) { issues.push({ w, m }); appendFileSync(OUT, `${w} :: ${m}\n`); } };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage();
let where = 'setup';
p.on('pageerror', (e) => add(where, 'PAGE ERROR: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) add(where, 'CONSOLE: ' + m.text().slice(0, 200)); });
p.on('dialog', (d) => { add(where, 'native dialog: ' + d.message()); d.dismiss(); });
await p.goto(BASE); await p.click('[data-testid=setup-demo]'); await p.fill('#pw1', 'CrawlPass2026'); await p.fill('#pw2', 'CrawlPass2026'); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=pw-STU001]', { timeout: 90000 }); const spw = (await p.textContent('[data-testid=pw-STU001]')).trim(); await p.click('[data-testid=setup-continue]');
const login = async (id, pw) => { await p.goto(BASE); await p.waitForSelector('#login-id'); await p.fill('#login-id', id); await p.fill('#login-pw', pw); await p.click('[data-testid=login-submit]'); await p.waitForSelector('.shell', { timeout: 20000 }); };
const closeAll = async () => { for (let i = 0; i < 3; i++) { if (await p.locator('.modal-bg').count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } } };
const SKIP = /sign out|delete|remove|trash|reset|deactivate|replace|end$|stop tracking|logout|reload|share/i;
async function crawl(route) {
  where = route; await p.goto(BASE + '#' + route); await p.waitForTimeout(700);
  const t = await p.locator('.content').innerText().catch(() => '');
  if (/Something went wrong/.test(t)) { add(route, 'ERROR BOUNDARY on load: ' + t.slice(0, 200)); return; }
  const btns = p.locator('.content button:visible, .content [role=tab]:visible');
  const n = Math.min(await btns.count(), 22);
  for (let i = 0; i < n; i++) {
    const el = btns.nth(i); let label = '';
    try { label = ((await el.getAttribute('aria-label')) || (await el.innerText())).trim().slice(0, 40); } catch { continue; }
    if (!label || SKIP.test(label) || (await el.isDisabled().catch(() => true))) continue;
    where = `${route} › [${label}]`;
    try {
      await el.click({ timeout: 2500 }); await p.waitForTimeout(200);
      const tx = await p.locator('body').innerText();
      if (/Something went wrong/.test(tx)) { add(where, 'ERROR BOUNDARY: ' + (await p.locator('.content').innerText()).slice(0, 200)); await p.goto(BASE + '#' + route); await p.waitForTimeout(500); }
      // if a form opened, try submitting it empty and filled
      if (await p.locator('[data-testid=form-submit]').count()) {
        await p.click('[data-testid=form-submit]'); await p.waitForTimeout(300);
        if (await p.locator('.modal [data-testid=form-submit]').count()) {
          const errs = await p.locator('.modal .err').count();
          const toastErr = await p.locator('.toast-err').count();
          if (!errs && !toastErr) add(where, 'Form did not submit and showed no validation message');
        }
      }
      if (!(p.url().includes(route.split('/').slice(0, 3).join('/')))) { await p.goto(BASE + '#' + route); await p.waitForTimeout(400); }
      await closeAll();
    } catch (e) { await closeAll(); }
  }
  where = route;
}
const admin = ['/a/overview', '/a/students', '/a/comparison', '/a/timetable', '/a/goals', '/a/roadmaps', '/a/exams', '/a/universities', '/a/scholarships', '/a/applications', '/a/reports', '/a/transfer', '/a/feedback', '/a/notifications', '/a/settings', '/a/backup', '/a/diagnostics'];
if (PART === 'admin') { await login('ADMIN001', 'CrawlPass2026');
for (const r of admin) await crawl(r); }
if (PART === 'detail') { await login('ADMIN001', 'CrawlPass2026');
await p.goto(BASE + '#/a/students'); await p.locator('tbody tr', { hasText: 'STU001' }).click(); await p.waitForTimeout(500);
const sid = p.url().split('#')[1].split('/')[3];
for (const t of ['overview', 'profile', 'targets', 'timetable', 'roadmap', 'exams', 'universities', 'scholarships', 'applications', 'documents', 'mentor', 'activity', 'analytics']) await crawl(`/a/students/${sid}/${t}`);
}
if (PART === 'student') { await login('STU001', spw);
for (const r of ['dashboard', 'profile', 'goals', 'planner', 'calendar', 'timetable', 'roadmap', 'exams', 'mocks', 'universities', 'scholarships', 'applications', 'documents', 'resources', 'journal', 'analytics', 'reports', 'notifications', 'settings', 'diagnostics']) await crawl('/s/' + r);
// mobile layout check
await p.setViewportSize({ width: 390, height: 844 });
for (const r of ['/s/dashboard', '/s/calendar', '/s/roadmap', '/s/planner', '/s/exams']) {
  where = 'mobile ' + r; await p.goto(BASE + '#' + r); await p.waitForTimeout(600);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 4) add(where, `Horizontal overflow ${over}px on phone width`);
}
}
console.log(JSON.stringify(issues, null, 1)); console.log('TOTAL', issues.length);
await b.close();
