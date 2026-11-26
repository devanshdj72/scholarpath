import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/'; const b = await chromium.launch();
for (const [id, pw, area] of [['atharva', 'atharvaaj29', '#/a/'], ['Rishita', 'MyPenguin23', '#/s/'], ['Vedika', 'Iloveyou3000', '#/s/']]) {
  const p = await (await b.newContext()).newPage(); await p.goto(BASE); await p.waitForSelector('#login-id', { timeout: 30000 });
  await p.fill('#login-id', id); await p.fill('#login-pw', pw); await p.click('[data-testid=login-submit]'); await p.waitForSelector('.shell', { timeout: 20000 }); await p.waitForTimeout(500);
  console.log(id, p.url().includes(area) ? 'OK' : 'WRONG AREA');
}
await b.close();
