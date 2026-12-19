import assert from 'node:assert/strict';
import { open, readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { makoFiles, discFiles, makePlan, packageSize, titleUpdateFiles, writePackage } from '../install.js';
import { loadRelease, releaseFiles, shaderFiles } from '../release.js';

async function localFile(full, path = basename(full)) {
  const { size } = await stat(full);
  return { path, size, async read(offset, length) {
    const file = await open(full);
    try {
      const bytes = Buffer.alloc(length);
      const { bytesRead } = await file.read(bytes, 0, length, offset);
      return bytes.subarray(0, bytesRead);
    } finally {
      await file.close();
    }
  } };
}

async function directory(root, relative = '') {
  const files = [];
  for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
    const path = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...await directory(root, path));
    if (entry.isFile()) files.push(await localFile(join(root, path), path));
  }
  return files;
}

const args = process.argv.slice(2);
const releaseArg = args.find(arg => arg.startsWith('--release='));
const mediaId = args.find(arg => arg.startsWith('--media-id='))?.split('=')[1];
const otherTu = args.find(arg => arg.startsWith('--reject-tu='))?.slice('--reject-tu='.length);
const [source, tu, build, dlcs, output] = args.filter(arg => !arg.startsWith('--'));
if (!build) throw new Error('Usage: node test/verify-local.mjs <disc-folder-or-iso> <tu-folder-or-stfs> <build-or-shaders-folder> [dlc-folder] [output-zip] [--release=<base-url>] [--media-id=<id>] [--reject-tu=<path>]');
const game = (await stat(source)).isDirectory() ? await directory(source) : await discFiles(await localFile(source));
const updateFrom = async path => (await stat(path)).isDirectory() ? directory(path) : titleUpdateFiles(await localFile(path));
const update = await updateFrom(tu);
let port = await directory(build);
if (releaseArg) {
  const url = new URL(releaseArg.slice('--release='.length));
  const fetchFile = (path, options) => fetch(new URL(path, url), options);
  const release = await loadRelease(fetchFile);
  assert(release);
  const runtime = await releaseFiles(release, fetchFile);
  assert.equal(runtime.filter(file => file.path === 'fnv.nro').length, 1);
  await assert.rejects(() => releaseFiles(release, () => new Response(new Uint8Array([1]))), /failed verification/);
  port = [...port.filter(file => shaderFiles.includes(file.path.toLowerCase()) && !runtime.some(item => item.path === file.path.toLowerCase())), ...runtime];
}
const manifest = JSON.parse(await readFile(new URL('../game-files.json', import.meta.url), 'utf8'));
const dlc = dlcs ? await directory(dlcs) : [];
let detected;
const entries = await makePlan({ game, update, port, dlc, manifest, onEdition: edition => { detected = edition; } });
if (mediaId) assert.equal(detected.mediaId, mediaId);
if (otherTu) {
  const wrongUpdate = await updateFrom(otherTu);
  await assert.rejects(() => makePlan({ game, update: wrongUpdate, port, dlc, manifest }),
    new RegExp(`default\\.xexp does not match TU5 for Media ID ${detected.mediaId}`));
}
const paths = entries.map(file => file.path);
if (port.some(file => makoFiles.includes(file.path))) {
  for (const name of makoFiles) {
    assert.equal(paths.filter(path => path === 'switch/fnv-nx/' + name).length, 1);
    await assert.rejects(() => makePlan({
      game, update, port: port.filter(file => file.path !== name), dlc, manifest,
    }), /missing mako-fg/);
  }
}
assert(paths.includes('switch/fnv-nx/game_root/default.xexp'));
assert(paths.includes('switch/fnv-nx/update/Update.bsa'));
assert(paths.includes('switch/fnv-nx/update/Update.esm'));
assert.equal(paths.filter(path => path.startsWith('switch/fnv-nx/dlc/')).length, dlc.length);
assert(paths.includes('switch/fnv-nx/cache/vfs_index_game_root.bin'));
if (port.some(file => file.path === 'cache/startup_reads.bin')) {
  assert.equal(paths.filter(path => path === 'switch/fnv-nx/cache/startup_reads.bin').length, 1);
}
await assert.rejects(() => makePlan({ game: game.filter(file => file.path !== 'default.xex'), update, port, dlc, manifest }), /default\.xex/i);
const localizedNames = [
  'Data/CreditsWacky.txt', 'Data/credits.txt', 'Data/final_master_xml.dat',
  'Data/Fallout - Voices1.bsa', 'Data/FalloutNV.esm', 'Data/Video/FNVIntro.bik',
];
const gameByPath = new Map(game.map(file => [file.path.toLowerCase(), file]));
const differentLocaleSizes = { ...manifest };
for (const name of localizedNames) differentLocaleSizes[name] = gameByPath.get(name.toLowerCase()).size + 1;
const localizedPlan = await makePlan({ game, update, port, dlc, manifest: differentLocaleSizes });
for (const name of localizedNames) {
  const entry = localizedPlan.find(file => file.path.toLowerCase() === `switch/fnv-nx/game_root/${name.toLowerCase()}`);
  assert.equal(entry?.size, gameByPath.get(name.toLowerCase()).size, name);
}
const intro = gameByPath.get('data/video/fnvintro.bik');
const damagedIntro = { ...intro, size: intro.size - 1 };
await assert.rejects(() => makePlan({
  game: game.map(file => file === intro ? damagedIntro : file), update, port, manifest,
}), /FNVIntro\.bik \(unrecognized or truncated file\)/);
await assert.rejects(() => makePlan({
  game: game.filter(file => file !== intro), update, port, manifest,
}), /missing or empty.*FNVIntro\.bik/);
const sound = 'Data/Fallout - Sound.bsa';
await assert.rejects(() => makePlan({
  game, update, port, manifest: { ...manifest, [sound]: gameByPath.get(sound.toLowerCase()).size + 1 },
}), /Fallout - Sound\.bsa \(found \d+ bytes, expected \d+\)/);
await assert.rejects(() => makePlan({ game, update, port: port.filter(file => file.path !== 'fnv.nro'), dlc, manifest }), /fnv\.nro/i);
await assert.rejects(() => makePlan({
  game, update, port: port.filter(file => file.path.toLowerCase() !== 'deko3d_glsl.bin'), dlc, manifest,
}), /lack deko3d_glsl\.bin.*automatic shader build/);
const unexpectedDownload = async () => { throw new Error('Runtime downloaded before validating the inputs'); };
await assert.rejects(() => makePlan({ game, update: [], port: unexpectedDownload, dlc, manifest }), /default\.xexp/i);
await assert.rejects(() => makePlan({
  game, update, port: unexpectedDownload, dlc: [{ path: 'invalid-dlc', size: 4, read: async () => new Uint8Array(4) }],
  manifest,
}), /invalid-dlc is not a Fallout/);
const index = port.find(file => file.path.toLowerCase() === 'deko3d_shaders.bin.idx');
if (index) {
  const withIndex = replacement => port.map(file => file === index ? replacement : file);
  const truncated = { ...index, size: 80 };
  await assert.rejects(() => makePlan({ game, update, port: withIndex(truncated), dlc, manifest }), /cache and index do not match/);
  const incorrectKey = {
    ...index,
    async read(offset, length) {
      const bytes = new Uint8Array(await index.read(offset, length));
      if (offset === 0 && length === 80) bytes[40] ^= 1;
      return bytes;
    },
  };
  await assert.rejects(() => makePlan({ game, update, port: withIndex(incorrectKey), dlc, manifest }), /cache and index do not match/);
  const cache = port.find(file => file.path.toLowerCase() === 'deko3d_shaders.bin');
  const first = Buffer.from(await cache.read(24, 16));
  const recordSize = first.readUInt32LE(8);
  const record = await cache.read(24, 12 + recordSize);
  const appended = {
    ...cache,
    size: cache.size + record.length,
    async read(offset, length) {
      if (offset >= cache.size) return record.subarray(offset - cache.size, offset - cache.size + length);
      return cache.read(offset, Math.min(length, cache.size - offset));
    },
  };
  const appendedPlan = await makePlan({ game, update, port: port.map(file => file === cache ? appended : file), dlc, manifest });
  assert.equal(appendedPlan.find(file => file.path.endsWith('/deko3d_shaders.bin')).size, appended.size);
}
assert.equal(await loadRelease(() => new Response(null, {status:404})), null);
for (const release of [null, {format:1,target:'425307E0-4AC955AA-TU5',version:'v1.0',files:[null]}]) {
  await assert.rejects(() => loadRelease(() => Response.json(release)), /manifest is invalid/);
}
console.log(`${detected.language} ${detected.mediaId} TU5 ${detected.updateVersion}. ${paths.length} validated entries. Expected ZIP size ${packageSize(entries)} bytes.`);
if (output) {
  const destination = await open(output, 'wx');
  try {
    await writePackage(entries, {
      async write(bytes) { await destination.writeFile(bytes); },
      async close() { await destination.sync(); },
    });
    assert.equal((await destination.stat()).size, packageSize(entries));
  } finally {
    await destination.close();
  }
}
