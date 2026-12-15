const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const tools = ['mpprofit', 'remont', 'docs', 'cleaning', 'realtor', 'tutor', 'photo'];
let ok = true;

for (const t of tools) {
  const html = fs.readFileSync(path.join(root, t, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, t, 'app.js'), 'utf8');
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  const refs = new Set([...js.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]));
  const missing = [...refs].filter(id => !ids.has(id));
  console.log(t, 'html ids:', ids.size, 'refs:', refs.size, 'missing:', missing.length ? missing : 'none');
  if (missing.length) ok = false;
  for (const f of ['styles.css', 'app.js']) {
    if (!fs.existsSync(path.join(root, t, f))) { console.log('MISSING FILE', t, f); ok = false; }
  }
}

const hub = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const t of tools) {
  const linked = hub.includes('href="' + t + '/"');
  const exists = fs.existsSync(path.join(root, t, 'index.html'));
  console.log('hub ->', t, 'linked:', linked, 'exists:', exists);
  if (!linked || !exists) ok = false;
}

console.log(ok ? 'DOM CHECK PASSED' : 'DOM CHECK FAILED');
process.exit(ok ? 0 : 1);
