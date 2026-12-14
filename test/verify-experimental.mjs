import assert from 'node:assert/strict';
import { makePlan } from '../install.js';

const encoder = new TextEncoder();
const file = (path, bytes) => ({ path, size: bytes.length, read: async (at, n) => bytes.slice(at, at + n) });
const writeMagic = (bytes, magic) => bytes.set(encoder.encode(magic));

const source = new Uint8Array(0x400);
const xex = new DataView(source.buffer);
writeMagic(source, 'XEX2');
xex.setUint32(16, 0x80);
xex.setUint32(20, 1);
xex.setUint32(24, 0x00040006);
xex.setUint32(28, 0x40);
xex.setUint32(0x40, 0x28d1e279);
xex.setUint32(0x44, 3);
xex.setUint32(0x4c, 0x425307e0);
source[0x88] = 42;

const patch = new Uint8Array(0x100);
const xexp = new DataView(patch.buffer);
writeMagic(patch, 'XEX2');
xexp.setUint32(20, 1);
xexp.setUint32(24, 0x000005ff);
xexp.setUint32(28, 0x40);
xexp.setUint32(0x40, 0x4c);
xexp.setUint32(0x44, 0x506);
xexp.setUint32(0x48, 3);
patch.set(new Uint8Array(await crypto.subtle.digest('SHA-1', source.slice(0x88, 0x188))), 0x4c);

const bsa = new Uint8Array(36);
const esm = new Uint8Array(24);
writeMagic(bsa, 'BSA\0');
writeMagic(esm, 'TES4');
const nro = new Uint8Array(20);
nro.set(encoder.encode('NRO0'), 16);
const glsl = new Uint8Array([66, 68, 75, 71, 1, 0, 0, 0]);
const update = [file('default.xexp', patch), file('Update.bsa', bsa), file('Update.esm', esm)];
let edition;
const args = {
  game: [file('default.xex', source)], update, manifest: { 'default.xex': source.length },
  port: [file('fnv.nro', nro), file('fnv.toml', encoder.encode('frame_cap = "30"')), file('deko3d_glsl.bin', glsl)],
  onEdition: value => { edition = value; },
};
const plan = await makePlan(args);
assert.equal(edition.verifySourceSignature, true);
assert.ok(!edition.experimental);
assert.equal(edition.updateVersion, '0.0.5.6');
assert(plan.some(entry => entry.path.endsWith('/update/Update.esm')));

const withIni = bytes => makePlan({
  ...args, game: [...args.game, file('Fallout.ini', bytes)],
  manifest: { ...args.manifest, 'Fallout.ini': 19929 },
});
for (const size of [19928, 19929]) {
  const ini = new Uint8Array(size).fill(32);
  const entries = await withIni(ini);
  const saved = entries.find(entry => entry.path.endsWith('/game_root/Fallout.ini'));
  assert.equal(saved.size, size);
  assert.deepEqual(await saved.read(0, size), ini);
}
for (const size of [19927, 19930]) {
  await assert.rejects(() => withIni(new Uint8Array(size)), /Fallout.ini .*expected 19928 or 19929/);
}

const mismatched = patch.slice();
mismatched[0x4c] ^= 1;
await assert.rejects(() => makePlan({ ...args, update: [file('default.xexp', mismatched), ...update.slice(1)] }),
  /does not match this disc/);
console.log('Italian installer accepts a matching patch and rejects a mismatched source signature.');
