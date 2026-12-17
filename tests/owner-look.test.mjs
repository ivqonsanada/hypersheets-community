import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerLook } from '../tools/lib/owner-look.mjs';

const found = (text) => ownerLook({ title: { en: text } }).map((l) => `${l.kind} ${l.found}`);

test('social hosts are listed as whole names, also inside a longer host and in full-width letters', () => {
  for (const host of ['linktr.ee', 'instagram.com', 'tiktok.com', 'x.com', 'facebook.com', 'youtube.com', 'line.me']) {
    assert.deepEqual(found(`cek ${host}/ana`).filter((f) => f.startsWith('host ')), [`host ${host}`], host);
  }
  // line.me is listed as a host; the plain word line is not, since English code text uses it everywhere
  assert.deepEqual(found('line.me/ana'), ['host line.me']);
  assert.deepEqual(found('m.facebook.com'), ['host facebook.com']);
  assert.deepEqual(found('INSTAGRAM.COM'), ['host INSTAGRAM.COM']);
  assert.deepEqual(found('ｔｉｋｔｏｋ．ｃｏｍ'), ['host tiktok.com']);
  for (const fine of ['fax.com', 'box.compare', 'youtube.community', 'myline.me']) {
    assert.deepEqual(found(fine), [], fine);
  }
});

test('an @handle is listed, an address or a file name is not', () => {
  assert.deepEqual(found('follow @ana_belajar.'), ['handle @ana_belajar']);
  assert.deepEqual(found('(@budi.dev)'), ['handle @budi.dev']);
  for (const fine of ['logo@2x.png', 'a @ b', '@', 'x@@y']) {
    assert.deepEqual(found(fine), [], fine);
  }
});

test('the words dm, ig, wa, discord and telegram are listed whole, in any letter case', () => {
  for (const word of ['dm', 'IG', 'Wa', 'Discord', 'TELEGRAM']) {
    assert.deepEqual(found(`langsung ${word} aku`), [`word ${word}`], word);
  }
  for (const fine of ['admin', 'wajib', 'online', 'discordant', 'click-the-line', 'wa-1', 'big', 'line', 'each line']) {
    assert.deepEqual(found(fine), [], fine);
  }
});

test('every string is walked, with its path, in file order', () => {
  const pack = { title: { id: 'Halo', en: 'Hi' }, items: [{ brief: { id: 'dm aku', en: 'ok' } }, { spec: { lines: ['x', 'ig @ana'] } }] };
  assert.deepEqual(ownerLook(pack), [
    { path: 'items[0].brief.id', kind: 'word', found: 'dm' },
    { path: 'items[1].spec.lines[1]', kind: 'handle', found: '@ana' },
    { path: 'items[1].spec.lines[1]', kind: 'word', found: 'ig' },
  ]);
  assert.deepEqual(ownerLook(null), []);
  assert.deepEqual(ownerLook(7), []);
});
