import { listXiso } from './lib/xiso.js';
import { readStfs } from './lib/stfs.js';
import { VfsIndex } from './lib/vfs_index.js';
import { ZipWriter, zipSize } from './lib/zip.js';
import { editions, titleId, updateFiles } from './editions.js';

const root = 'switch/fnv-nx';
const gib = 1024 ** 3;
const requiredPort = ['fnv.nro', 'fnv.toml', 'deko3d_glsl.bin'];
export const makoFiles = ['mako-fg/mixture.f32', 'mako-fg/motion.dksh', 'mako-fg/transport-v2.dksh'];
const knownPort = [...makoFiles, ...requiredPort, 'deko3d_shaders.bin', 'deko3d_shaders.bin.idx', 'pipeline_list.bin', 'cache/startup_reads.bin'];
const cacheTags = ['uam110-sw8-bnx4\0', 'uam110-sw8-bnx7\0'];
const ascii = (bytes) => String.fromCharCode(...bytes);
const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const localizedFiles = new Map([
  ['Data/CreditsWacky.txt', null],
  ['Data/credits.txt', null],
  ['Data/final_master_xml.dat', null],
  ['Data/Fallout - Voices1.bsa', async file => {
    const header = await file.read(0, 36);
    if (header.length !== 36 || ascii(header.subarray(0, 4)) !== 'BSA\0') return false;
    const view = viewOf(header);
    const directory = view.getUint32(8, true);
    const folders = view.getUint32(16, true);
    const records = view.getUint32(20, true);
    const names = view.getUint32(24, true) + view.getUint32(28, true);
    return view.getUint32(4, true) === 104 && directory >= 36 && folders > 0 && records > 0 &&
      directory + 16 * (folders + records) + names < file.size;
  }],
  ['Data/FalloutNV.esm', async file => {
    const header = await file.read(0, 24);
    if (header.length !== 24 || ascii(header.subarray(0, 4)) !== '4SET') return false;
    const next = 24 + viewOf(header).getUint32(4);
    if (next + 24 > file.size) return false;
    const group = await file.read(next, 24);
    if (group.length !== 24 || ascii(group.subarray(0, 4)) !== 'PURG') return false;
    const length = viewOf(group).getUint32(4);
    return length >= 24 && next + length <= file.size;
  }],
  ['Data/Video/FNVIntro.bik', async file => {
    const header = await file.read(0, 20);
    return header.length === 20 && ascii(header.subarray(0, 3)) === 'BIK' &&
      viewOf(header).getUint32(4, true) + 8 === file.size && viewOf(header).getUint32(8, true) > 0;
  }],
]);

async function verifySignedDiscUpdate(patch, disc) {
  const invalid = () => new Error('The Italian TU5 patch does not match this disc. Use Media ID 28D1E279 and its tu00000006_00000000 update.');
  const data = await readForVerification(required(patch, 'default.xexp', 'TU5'), 16 * 1024 ** 2);
  if (data.length < 24 || ascii(data.subarray(0, 4)) !== 'XEX2') throw invalid();
  const header = viewOf(data);
  const end = 24 + 8 * header.getUint32(20);
  if (end > data.length) throw invalid();
  let delta;
  for (let at = 24; at < end; at += 8) {
    if (header.getUint32(at) === 0x000005ff) {
      delta = header.getUint32(at + 4);
      break;
    }
  }
  if (!delta || delta < end || delta + 0x4c > data.length) throw invalid();
  const size = header.getUint32(delta);
  const target = header.getUint32(delta + 4);
  if (size < 0x4c || delta + size > data.length || (target >>> 8) !== 5 ||
      header.getUint32(delta + 8) !== disc.sourceVersion) throw invalid();
  // XEX delta descriptors identify their source by the SHA-1 of its RSA signature.
  const source = new Uint8Array(await crypto.subtle.digest('SHA-1', disc.sourceSignature));
  if (!source.every((byte, i) => byte === data[delta + 12 + i])) throw invalid();
  const checks = [['Update.bsa', ['BSA\0']], ['Update.esm', ['TES4', '4SET']]];
  for (const [name, magic] of checks) {
    const file = required(patch, name, 'TU5');
    if (file.size < 24 || file.size > 16 * 1024 ** 2 || !magic.includes(ascii(await file.read(0, 4))))
      throw new Error(`Invalid or truncated Italian TU5 file: ${name}.`);
  }
  return `0.0.5.${target & 0xff}`;
}

export function blobFile(blob, path = blob.name) {
  return { path, size: blob.size, read: async (offset, size) =>
    new Uint8Array(await blob.slice(offset, offset + size).arrayBuffer()) };
}

export function directoryFiles(list) {
  return Array.from(list, (file) => blobFile(file, file.webkitRelativePath.split('/').slice(1).join('/')));
}

function pathMap(files) {
  const map = new Map();
  for (const file of files) {
    if (file.path.split('/').some(part => !part || /^[.]{1,2}$/.test(part) ||
        /[\\:<>|"*?\u0000-\u001f]/.test(part) || /[ .]$/.test(part))) {
      throw new Error(`Invalid SD path: ${file.path}`);
    }
    const key = file.path.toLowerCase();
    if (map.has(key)) throw new Error(`Duplicate path: ${file.path}`);
    map.set(key, file);
  }
  for (const path of map.keys()) {
    const parts = path.split('/');
    while (parts.length > 1) {
      parts.pop();
      if (map.has(parts.join('/'))) throw new Error(`A file blocks the folder for ${path}`);
    }
  }
  return map;
}

function required(map, name, source) {
  const file = map.get(name.toLowerCase());
  if (!file?.size) throw new Error(`${source} is missing ${name} or the file is empty.`);
  return file;
}

async function readForVerification(file, maximum) {
  if (file.size > maximum) throw new Error(`Unexpected size for ${file.path}.`);
  const bytes = await file.read(0, file.size);
  if (bytes.length !== file.size) throw new Error(`Could not read ${file.path}.`);
  return bytes;
}

async function sha256(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function identifyEdition(file) {
  const bytes = await readForVerification(file, 128 * 1024 ** 2);
  const invalid = () => new Error('default.xex has no valid Xbox 360 execution header.');
  if (bytes.length < 24 || ascii(bytes.subarray(0, 4)) !== 'XEX2') throw invalid();
  const header = viewOf(bytes);
  const end = 24 + 8 * header.getUint32(20);
  if (end > bytes.length) throw invalid();
  let execution;
  for (let offset = 24; offset < end; offset += 8) {
    if (header.getUint32(offset) !== 0x00040006) continue;
    execution = header.getUint32(offset + 4);
    break;
  }
  if (execution === undefined || execution < end || execution + 24 > bytes.length) throw invalid();
  if (header.getUint32(execution + 12) !== titleId) {
    throw new Error('default.xex is not Fallout: New Vegas for Xbox 360 (Title ID 425307E0).');
  }
  const mediaId = header.getUint32(execution).toString(16).toUpperCase().padStart(8, '0');
  const edition = editions.get(mediaId);
  if (!edition) throw new Error(`Media ID ${mediaId} is unsupported. Supported Media IDs: ${[...editions.keys()].join(', ')}.`);
  if (edition.verifySourceSignature) {
    const signature = header.getUint32(16) + 8;
    if (signature < end || signature + 256 > bytes.length) throw invalid();
    return { mediaId, ...edition, sourceSignature: bytes.slice(signature, signature + 256),
      sourceVersion: header.getUint32(execution + 4) };
  }
  if (await sha256(bytes) !== edition.xexHash) {
    throw new Error(`default.xex does not match the supported disc executable for Media ID ${mediaId}.`);
  }
  return { mediaId, ...edition };
}

export async function discFiles(image) {
  const files = await listXiso(image.read, image.size);
  if (!files) throw new Error('Choose an Xbox 360 disc image or the extracted disc folder.');
  return files.map(file => ({ ...file, read: (at, count) => image.read(file.offset + at, count) }));
}

export async function titleUpdateFiles(update) {
  const pkg = await readStfs(update.read, update.size);
  if (pkg.titleId !== titleId || pkg.contentType !== 0x000b0000) {
    throw new Error('Choose the Xbox 360 title update for Fallout: New Vegas.');
  }
  return pkg.files.filter(file => updateNames.has(file.path.toLowerCase()))
    .map(file => {
      let bytes;
      return { ...file, read: async (at, count) => {
        bytes ??= await file.read();
        return bytes.subarray(at, at + count);
      } };
    });
}

const updateNames = new Set(updateFiles.map(name => name.toLowerCase()));

async function checkCachePair(cache, index) {
  const mismatch = () => new Error('The shader cache and index do not match. Select the pair from the same build.');
  const [header, idx] = await Promise.all([cache.read(0, 24), index.read(0, 80)]);
  if (header.length !== 24 || idx.length !== 80 || ascii(header.subarray(0, 4)) !== 'BDKC' ||
      ascii(idx.subarray(0, 4)) !== 'BDKI' || viewOf(header).getUint32(4, true) !== 1 ||
      viewOf(idx).getUint32(4, true) !== 1 ||
      !cacheTags.includes(ascii(header.subarray(8))) || ascii(idx.subarray(8, 24)) !== ascii(header.subarray(8))) throw mismatch();
  const view = viewOf(idx);
  const length = view.getBigUint64(24, true);
  const count = view.getBigUint64(32, true);
  // The runtime can append new DKSH records after the indexed prefix.
  if (length > BigInt(cache.size) || count === 0n || count >= 16n * 1024n * 1024n ||
      BigInt(index.size) !== 80n + 16n * count || length < 24n + count * 76n) throw mismatch();
  const boundaries = [[40, 56, 72], [48, 64, 76]];
  for (const [keyAt, offsetAt, sizeAt] of boundaries) {
    const key = view.getBigUint64(keyAt, true);
    const offset = view.getBigUint64(offsetAt, true);
    const size = view.getUint32(sizeAt, true);
    const end = offset + BigInt(size);
    if (offset < 36n || size < 64 || size >= 2 ** 24 || end > length ||
        (keyAt === 40 && offset !== 36n) || (keyAt === 48 && end !== length)) throw mismatch();
    const bytes = await cache.read(Number(offset) - 12, 16);
    const record = viewOf(bytes);
    if (bytes.length !== 16 || record.getBigUint64(0, true) !== key || record.getUint32(8, true) !== size ||
        ascii(bytes.subarray(12)) !== 'DKSH') throw mismatch();
  }
}

async function validateDlc(dlc) {
  const files = [...pathMap(dlc).values()];
  for (const file of files) {
    const info = await file.read(0, 0x364);
    const view = viewOf(info);
    if (info.length < 0x364 || !['LIVE', 'PIRS', 'CON '].includes(ascii(info.subarray(0, 4))) ||
        view.getUint32(0x360) !== titleId || view.getUint32(0x344) !== 2 || file.path.includes('/')) {
      throw new Error(`${file.path} is not a Fallout: New Vegas Xbox 360 DLC package.`);
    }
  }
  return files;
}

export async function makePlan({ game, update, port, dlc = [], manifest, onEdition }) {
  const disc = pathMap(game);
  const edition = await identifyEdition(required(disc, 'default.xex', 'Game'));
  if (!edition.verifySourceSignature) onEdition?.(edition);
  const missing = Object.keys(manifest).filter(name => !disc.get(name.toLowerCase())?.size);
  if (missing.length) throw new Error(`Game files are missing or empty (${missing.length}): ${missing.slice(0, 8).join(', ')}.`);
  const mismatches = [];
  for (const [name, referenceSize] of Object.entries(manifest)) {
    const file = disc.get(name.toLowerCase());
    const size = edition.fileSizes?.[name] ?? referenceSize;
    const allowed = Array.isArray(size) ? size : [size];
    if (allowed.includes(file.size)) continue;
    if (localizedFiles.has(name)) {
      const validate = localizedFiles.get(name);
      if (!validate || await validate(file)) continue;
      mismatches.push(`${name} (unrecognized or truncated file)`);
    } else {
      mismatches.push(`${name} (found ${file.size} bytes, expected ${allowed.join(' or ')})`);
    }
  }
  if (mismatches.length) throw new Error(`Game files do not match this build (${mismatches.length}): ${mismatches.slice(0, 8).join(', ')}.`);
  const patch = pathMap(update);
  if (edition.verifySourceSignature) {
    edition.updateVersion = await verifySignedDiscUpdate(patch, edition);
    onEdition?.(edition);
  } else {
    for (const name of updateFiles) {
      const file = required(patch, name, 'TU5');
      const bytes = await readForVerification(file, 16 * 1024 ** 2);
      if (await sha256(bytes) !== edition.updateHashes[name]) {
        throw new Error(`${name} does not match TU5 for Media ID ${edition.mediaId}. Choose ${edition.updatePackage} (${edition.updateVersion}) or its extracted files.`);
      }
    }
  }
  const dlcFiles = await validateDlc(dlc);
  const runtime = pathMap(typeof port === 'function' ? await port(edition) : port);
  if (!runtime.get('deko3d_glsl.bin')?.size) {
    throw new Error('The selected files lack deko3d_glsl.bin. Use the automatic shader build or choose a prepared build folder that contains the library.');
  }
  for (const name of requiredPort) required(runtime, name, 'Port folder');
  const nro = await runtime.get('fnv.nro').read(16, 4);
  const glsl = await runtime.get('deko3d_glsl.bin').read(0, 8);
  if (ascii(nro) !== 'NRO0' || glsl.length !== 8 || ascii(glsl.subarray(0, 4)) !== 'BDKG' ||
      ![1, 2].includes(viewOf(glsl).getUint32(4, true))) {
    throw new Error('Use the current FNV-NX Switch NRO and its deko3d shader library.');
  }
  const dksh = runtime.get('deko3d_shaders.bin');
  const index = runtime.get('deko3d_shaders.bin.idx');
  if (Boolean(dksh) !== Boolean(index)) throw new Error('Select the DKSH cache together with its matching index.');
  if (dksh) await checkCachePair(dksh, index);
  if (makoFiles.some(name => runtime.has(name)) ||
      (dksh && ascii(await dksh.read(8, 16)) === 'uam110-sw8-bnx7\0')) {
    for (const name of makoFiles) required(runtime, name, 'Port folder');
  }

  const entries = [];
  const vfs = new VfsIndex();
  const add = (path, file) => entries.push({ ...file, path: `${root}/${path}` });
  for (const name of updateFiles) {
    const file = patch.get(name.toLowerCase());
    add(name === 'default.xexp' ? `game_root/${name}` : `update/${name}`, file);
    if (name === 'default.xexp') vfs.add(name, file.size);
  }
  for (const name of Object.keys(manifest)) {
    const file = disc.get(name.toLowerCase());
    add(`game_root/${name}`, file);
    vfs.add(name, file.size);
  }
  for (const name of knownPort) {
    if (runtime.has(name) && (name !== 'pipeline_list.bin' || dksh)) add(name, runtime.get(name));
  }
  for (const file of dlcFiles) add(`dlc/${file.path}`, file);
  const bytes = vfs.bytes(`/${root}/game_root`);
  add('cache/vfs_index_game_root.bin', { size: bytes.length, read: async (at, count) => bytes.subarray(at, at + count) });
  pathMap(entries);
  if (entries.some(file => file.size >= 4 * gib - 1)) throw new Error('One file exceeds the ZIP entry limit.');
  return entries;
}

export function packageSize(entries) {
  return zipSize(entries);
}

export async function writePackage(entries, sink, progress = () => {}) {
  const writer = new ZipWriter(sink);
  const total = packageSize(entries);
  let last = 0;
  for (const file of entries) {
    const chunks = async function* () {
      for (let at = 0; at < file.size; at += 8 * 1024 ** 2) {
        const size = Math.min(8 * 1024 ** 2, file.size - at);
        const bytes = await file.read(at, size);
        if (bytes.length !== size) throw new Error(`Could not read ${file.path} at byte ${at}.`);
        yield bytes;
        if (performance.now() - last > 100) {
          progress(writer.offset / total, file.path);
          last = performance.now();
        }
      }
    };
    await writer.addFile(file.path, file.size, chunks());
  }
  await writer.finish();
  progress(1, 'FNV-NX.zip');
}
