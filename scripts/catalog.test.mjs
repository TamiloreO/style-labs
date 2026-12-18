// Run after `node build.mjs`, alongside the existing gallery tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as read } from 'node:fs';
import { runInNewContext } from 'node:vm';

const text = name => read(new URL('../' + name, import.meta.url), 'utf8');
const entries = JSON.parse(text('src/registry.json'));
const page = text('public/index.html');
const ids = entries.map(e => e.id);

test('every picker entry has one identity, source, gallery image and cached stylesheet', () => {
  const { window } = runInNewContext(text('public/registry.js') + '\n;({ window })', { window: {} });
  assert.equal(JSON.stringify(window.STYLE_REGISTRY), JSON.stringify(entries));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(entries.map(e => e.name.toLowerCase())).size, ids.length);
  const sw = text('public/sw.js');
  for (const {id, name, swatch} of entries) {
    assert.match(id, /^[a-z0-9-]+$/);
    assert.equal(swatch.length, 3);
    assert.ok(page.includes(`<span>${name}</span>`), id);
    assert.ok(sw.includes(`styles/${id}.css?v=${window.__stylelabVersion}`), id);
    assert.ok(text(`public/styles/${id}.css`).includes(id), id);
    assert.equal(read(new URL(`../assets/screenshots/${id}.webp`, import.meta.url)).toString('ascii', 8, 12), 'WEBP', id);
  }
});

test('the wordmark, link previews and three-digit headline follow the shared template', () => {
  assert.match(page, /<title>Style Labs by TamiloreO/);
  assert.equal(page.match(/class="brand__word">Style Labs</g)?.length, 2);
  for (const file of ['public/index.html', 'public/manus-routes.json', 'src/index.html', 'README.md']) {
    assert.doesNotMatch(text(file), /\bStyle Lab\b/i);
  }
  assert.ok(page.includes(`Browse all ${ids.length} styles`));
  assert.ok(page.includes(`class="hw">${ids.length}</span>`));
  assert.doesNotMatch(page, /\{\{\w+\}\}/);
  assert.match(text('public/styles/controls.css'), /html\[data-style\] :is\(\.switcher__arrow/);
});

test('deep links override a saved style and invalid keys fall back without losing it', () => {
  const boot = text('public/boot.js');
  function open(query, saved) {
    const result = {};
    runInNewContext(boot, {
      URLSearchParams, location: {search: query},
      localStorage: {getItem(key) {assert.equal(key, 'stylelab:style'); return saved;}},
      document: {
        documentElement: {setAttribute(key, value) {result[key] = value;}},
        createElement() {return {};}, head: {appendChild(sheet) {result.url = sheet.href;}},
      },
    });
    return result;
  }
  for (const id of ids) {
    const state = open(`?s=${id}`, 'swiss');
    assert.equal(state['data-style'], id);
    assert.ok(state.url.startsWith(`styles/${id}.css?v=`));
  }
  assert.equal(open('?s=invalid', ids.at(-1))['data-style'], ids.at(-1));
  assert.equal(open('', null)['data-style'], 'swiss');
});
