import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/'; const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(BASE); await p.click('[data-testid=setup-demo]'); await p.fill('#pw1', 'ProbePass2026'); await p.fill('#pw2', 'ProbePass2026'); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=pw-STU001]', { timeout: 90000 }); const spw = (await p.textContent('[data-testid=pw-STU001]')).trim(); await p.click('[data-testid=setup-continue]');
await p.fill('#login-id', 'STU001'); await p.fill('#login-pw', spw); await p.click('[data-testid=login-submit]'); await p.waitForSelector('.shell');
for (const r of ['dashboard','profile','goals','planner','calendar','timetable','roadmap','exams','mocks','universities','scholarships','applications','documents','resources','journal','analytics','reports','notifications','settings']) {
  await p.goto(BASE + '#/s/' + r); await p.waitForTimeout(500);
  const w = await p.evaluate(() => Math.max(...[...document.querySelectorAll('.content > *')].map((e) => e.scrollWidth - e.clientWidth)));
  if (w > 4) console.log('wide content on', r, w);
}
await p.goto(BASE + '#/s/planner'); await p.waitForTimeout(500); await p.screenshot({ path: 'tests/screenshots/16-mobile-planner.png' });
console.log('done'); await b.close();
