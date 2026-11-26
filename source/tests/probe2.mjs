import { chromium } from 'playwright';
const BASE = 'http://localhost:4173/'; const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(BASE); await p.click('[data-testid=setup-demo]'); await p.fill('#pw1', 'ProbePass2026'); await p.fill('#pw2', 'ProbePass2026'); await p.click('[data-testid=setup-submit]');
await p.waitForSelector('[data-testid=pw-STU001]', { timeout: 90000 }); const spw = (await p.textContent('[data-testid=pw-STU001]')).trim(); await p.click('[data-testid=setup-continue]');
await p.fill('#login-id', 'STU001'); await p.fill('#login-pw', spw); await p.click('[data-testid=login-submit]'); await p.waitForSelector('.shell');
await p.goto(BASE + '#/s/roadmap'); await p.waitForTimeout(700); await p.getByRole('button', { name: 'Kanban' }).click(); await p.waitForTimeout(300);
const card = p.locator('.kcol').nth(0).locator('.ms').first(); const t = (await card.locator('b').first().innerText()).trim();
console.log('draggable', await card.getAttribute('draggable'));
await card.dragTo(p.locator('.kcol').nth(3)); await p.waitForTimeout(1000);
console.log('in completed after dragTo:', (await p.locator('.kcol').nth(3).innerText()).includes(t), '| toasts:', await p.locator('.toasts').innerText());
// manual dispatch with a shared DataTransfer
const before = await p.locator('.kcol').nth(3).locator('.ms').count(); console.log('before', before);
await p.evaluate(() => { const src = document.querySelectorAll('.kcol')[0].querySelector('.ms'); const dst = document.querySelectorAll('.kcol')[3]; const dt = new DataTransfer();
  src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); });
await p.waitForTimeout(1000); console.log('toasts2:', await p.locator('.toasts').innerText(), '| completed count', await p.locator('.kcol').nth(3).locator('.ms').count());
await b.close();
