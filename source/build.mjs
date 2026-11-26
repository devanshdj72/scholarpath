// Build: esbuild bundle + copy static files + generate icons + service worker precache list.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const out = 'dist';
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
await build({ entryPoints: ['src/main.tsx'], bundle: true, minify: true, sourcemap: false, format: 'esm', target: ['es2022'], outfile: `${out}/app.js`, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none' });
cpSync('public', out, { recursive: true, filter: (s) => !s.endsWith('sw.template.js') });

// icons (sharp is optional — committed PNGs are used if it's missing)
try {
  const sharp = (await import('sharp')).default;
  const svg = readFileSync('public/icons/logo.svg');
  for (const s of [192, 512]) await sharp(svg, { density: 400 }).resize(s, s).png().toFile(`${out}/icons/icon-${s}.png`);
  const pad = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#0B1020"/><image href="data:image/svg+xml;base64,${svg.toString('base64')}" x="76" y="76" width="360" height="360"/></svg>`);
  await sharp(pad, { density: 300 }).resize(512, 512).png().toFile(`${out}/icons/maskable-512.png`);
  for (const f of ['icon-192.png', 'icon-512.png', 'maskable-512.png']) cpSync(`${out}/icons/${f}`, `public/icons/${f}`);
} catch (e) { if (!existsSync('public/icons/icon-192.png')) throw e; }

const files = [];
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); });
walk(out);
const assets = ['./', ...files.map((f) => './' + relative(out, f).split('\\').join('/'))];
const hash = createHash('sha256'); files.sort().forEach((f) => hash.update(readFileSync(f)));
const version = hash.digest('hex').slice(0, 12);
writeFileSync(`${out}/sw.js`, readFileSync('public/sw.template.js', 'utf8').replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets, null, 2)));
console.log(`Built ${files.length + 1} files · cache version ${version} · app.js ${(statSync(`${out}/app.js`).size / 1024).toFixed(0)} KB`);
