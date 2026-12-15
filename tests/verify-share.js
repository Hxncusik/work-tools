const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'analytics.js'), 'utf8');
const sandbox = {
  console: console,
  TextEncoder: TextEncoder,
  TextDecoder: TextDecoder,
  btoa: btoa,
  atob: atob,
  Date: Date,
  localStorage: {
    getItem: function () { return null; },
    setItem: function () { /* noop */ }
  },
  navigator: {},
  document: {
    addEventListener: function () { /* noop */ },
    createElement: function () { return {}; },
    head: { appendChild: function () { /* noop */ } }
  }
};
sandbox.window = {
  location: { pathname: '/', hash: '' },
  history: { replaceState: function () { /* noop */ } },
  WORK_TOOLS_CONFIG: { yandexMetricaId: 0 }
};

vm.createContext(sandbox);
vm.runInContext(code, sandbox);

const share = sandbox.window.workToolsShare;
assert.ok(share, 'workToolsShare exposed');

const state = {
  address: 'ул. Тверская, 12 · «Северный парк»',
  price: 12500000,
  advantages: 'Тихий этаж\nВид во двор',
  flags: { a: true, b: false }
};
const encoded = share.encodeState(state);
assert.ok(encoded && !/[+/=]/.test(encoded), 'base64url alphabet: ' + encoded);
assert.deepStrictEqual(JSON.parse(JSON.stringify(share.decodeState(encoded))), state);
console.log('OK share encode/decode roundtrip (cyrillic)');

sandbox.window.location.hash = '#s=' + encoded;
assert.deepStrictEqual(JSON.parse(JSON.stringify(share.stateFromHash())), state);
console.log('OK share stateFromHash');

console.log('SHARE CHECK PASSED');
