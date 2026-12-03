import assert from 'node:assert/strict';
import { open, readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { discFiles, makePlan, packageSize, titleUpdateFiles, writePackage } from '../install.js';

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

const [source, tu, build, dlcs, output] = process.argv.slice(2);
if (!build) throw new Error('Usage: node test/verify-local.mjs <disc-folder-or-iso> <tu-folder-or-stfs> <build-folder> [dlc-folder] [output-zip]');
const game = (await stat(source)).isDirectory() ? await directory(source) : await discFiles(await localFile(source));
const update = (await stat(tu)).isDirectory() ? await directory(tu) : await titleUpdateFiles(await localFile(tu));
const port = await directory(build);
const manifest = JSON.parse(await readFile(new URL('../game-files.json', import.meta.url), 'utf8'));
const dlc = dlcs ? await directory(dlcs) : [];
const entries = await makePlan({ game, update, port, dlc, manifest });
const paths = entries.map(file => file.path);
assert(paths.includes('switch/fnv-nx/game_root/default.xexp'));
assert(paths.includes('switch/fnv-nx/update/Update.bsa'));
assert(paths.includes('switch/fnv-nx/update/Update.esm'));
assert.equal(paths.filter(path => path.startsWith('switch/fnv-nx/dlc/')).length, dlc.length);
assert(paths.includes('switch/fnv-nx/cache/vfs_index_game_root.bin'));
await assert.rejects(() => makePlan({ game: game.filter(file => file.path !== 'default.xex'), update, port, dlc, manifest }), /default\.xex/i);
await assert.rejects(() => makePlan({ game, update, port: port.filter(file => file.path !== 'fnv.nro'), dlc, manifest }), /fnv\.nro/i);
await assert.rejects(() => makePlan({ game, update: [], port, dlc, manifest }), /default\.xexp/i);
console.log(`${paths.length} validated entries. Expected ZIP size ${packageSize(entries)} bytes.`);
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
