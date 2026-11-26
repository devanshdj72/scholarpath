import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/';
const b = await chromium.launch(); const p = await (await b.newContext({ acceptDownloads: true, viewport: { width: 1300, height: 900 } })).newPage();
const go = async (h) => { await p.goto(BASE + '#' + h); await p.waitForTimeout(500); };
const login = async (id, pw) => { await p.goto(BASE); await p.waitForSelector('#login-id'); await p.fill('#login-id', id); await p.fill('#login-pw', pw); await p.click('[data-testid=login-submit]'); };
const codes = {};
await p.goto(BASE); await p.click('[data-testid=setup-admin]');
await p.fill('#admin-id', 'atharva'); await p.locator('.field:has-text("Administrator name") input').fill('Atharva');
await p.fill('#pw1', 'atharvaaj29'); await p.fill('#pw2', 'atharvaaj29'); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=setup-continue]', { timeout: 60000 }); codes.ATHARVA = await p.textContent('[data-testid=admin-recovery]'); await p.click('[data-testid=setup-continue]');
await login('atharva', 'atharvaaj29'); await p.waitForSelector('.shell');
for (const [id, name, pw] of [['RISHITA', 'Rishita Namdeo', 'MyPenguin23'], ['VEDIKA', 'Vedika', 'Iloveyou3000']]) {
  await go('/a/students'); await p.getByRole('button', { name: 'New student account' }).click();
  await p.fill('#f_loginId', id); await p.fill('#f_name', name); await p.fill('#f_password', pw); await p.click('[data-testid=form-submit]');
  await p.waitForSelector('text=Account created', { timeout: 30000 }); await p.getByRole('button', { name: 'Done' }).click();
}
await p.click('[data-testid=logout]');
for (const [id, pw] of [['RISHITA', 'MyPenguin23'], ['VEDIKA', 'Iloveyou3000']]) {
  await login(id, pw); await p.waitForSelector('#fc-old');
  await p.fill('#fc-old', pw); await p.fill('#fc-new', pw); await p.fill('#fc-new2', pw); await p.getByRole('button', { name: 'Save password' }).click();
  await p.waitForSelector('[data-testid=recovery-code]', { timeout: 20000 }); codes[id] = await p.textContent('[data-testid=recovery-code]'); await p.getByRole('button', { name: 'I have saved it' }).click();
  await p.waitForSelector('.shell'); await p.click('[data-testid=logout]');
}
await login('atharva', 'atharvaaj29'); await p.waitForSelector('.shell');
await go('/a/backup'); await p.getByRole('button', { name: 'Everything (full)' }).click(); await p.getByRole('button', { name: 'JSON' }).click();
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=export-btn]')]);
await dl.saveAs('/home/claude/scholarpath/public/preload.json');
console.log(JSON.stringify(codes)); await b.close();
