// Pre-deploy checks. Run with: npm run check
// Catches the mistakes that would embarrass us in public.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let bad = 0;
const fail = (msg) => { console.error('FAIL:', msg); bad++; };
const ok = (msg) => console.log('ok  :', msg);

// 1. The knowledge base must stay valid JSON inside a classic script.
const browser = read('kb.js');
let kb = null;
try {
  kb = JSON.parse(browser.slice(browser.indexOf('['), browser.lastIndexOf(']') + 1));
  ok(`KB parses: ${kb.length} entries`);
} catch (e) {
  fail('kb.js is not parseable JSON: ' + e.message);
}

// 2. Unique ids, every entry has a usable answer.
if (kb) {
  const ids = new Set();
  for (const e of kb) {
    if (ids.has(e.id)) fail(`duplicate KB id ${e.id}`);
    ids.add(e.id);
    if (!e.a || e.a.length < 40) fail(`KB entry ${e.id} has no usable answer`);
  }
  if (!bad) ok('KB entries: unique ids and answers present');
}

// 3. No secrets in shipped files.
const secret = /sk-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
for (const f of ['index.html', 'chat.html', 'clinics.html', 'privacy.html', 'kb.js', 'lang.js', 'api/proxy.js', 'api/log.js', 'sw.js']) {
  if (!fs.existsSync(path.join(root, f))) continue;
  if (secret.test(read(f))) fail(`possible secret in ${f}`);
}
if (!bad) ok('no obvious secrets in shipped files');

// 4. The proxy must not accept a client system prompt, and must own the context.
const proxy = read('api/proxy.js');
if (/role\s*===\s*['"]system['"]/.test(proxy)) fail('api/proxy.js still honours a client system message');
else ok('proxy: context comes from the server KB only');

// 5. Every page links the privacy notice.
for (const f of ['index.html', 'chat.html', 'clinics.html']) {
  if (!read(f).includes('privacy.html')) fail(`${f} does not link privacy.html`);
}
if (!bad) ok('all pages link the privacy notice');

// 6. No question or answer text is sent to the log endpoint.
for (const f of ['chat.html']) {
  const s = read(f);
  if (/type:\s*'qa'/.test(s) || /type:\s*'feedback'/.test(s)) fail(`${f} still posts question or answer text to /api/log`);
}
if (!bad) ok('log endpoint receives ratings and signals only');

if (bad) { console.error(`\n${bad} problem(s)`); process.exit(1); }
console.log('\nall checks passed');
