import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/'; const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(BASE); await p.click('[data-testid=setup-demo]'); await p.fill('#pw1', 'ProbePass2026'); await p.fill('#pw2', 'ProbePass2026'); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=pw-STU001]', { timeout: 90000 }); const spw = (await p.textContent('[data-testid=pw-STU001]')).trim(); await p.click('[data-testid=setup-continue]');
await p.fill('#login-id', 'STU001'); await p.fill('#login-pw', spw); await p.click('[data-testid=login-submit]'); await p.waitForSelector('.shell');
for (const r of ['/s/dashboard', '/s/exams', '/s/roadmap', '/s/calendar', '/s/planner', '/s/analytics']) {
  await p.goto(BASE + '#' + r); await p.waitForTimeout(800);
  console.log(r, await p.evaluate(() => [...document.querySelectorAll('.content *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 2).slice(0, 6).map((e) => e.tagName + '.' + e.className + ' w=' + Math.round(e.getBoundingClientRect().width) + ' "' + (e.textContent || '').slice(0, 30) + '"')));
}
await b.close();
