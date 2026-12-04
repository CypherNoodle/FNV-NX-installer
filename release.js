import { blobFile } from './install.js';

const manifestURL = './release/manifest.json';
export const shaderFiles = ['deko3d_glsl.bin', 'deko3d_shaders.bin', 'deko3d_shaders.bin.idx'];
const runtimeFiles = ['fnv.nro', 'fnv.toml', 'pipeline_list.bin'];
const requiredRuntime = runtimeFiles.slice(0, 2);

export async function loadRelease(fetchFile = fetch) {
  const response = await fetchFile(manifestURL, { cache: 'no-cache' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Could not load the FNV-NX release manifest.');
  const release = await response.json();
  const files = release?.files;
  if (release?.format !== 1 || release.target !== '425307E0-4AC955AA-TU5' ||
      (release.mediaIds !== undefined && (!Array.isArray(release.mediaIds) || !release.mediaIds.length ||
        release.mediaIds.some(id => typeof id !== 'string' || !/^[0-9A-F]{8}$/.test(id)) ||
        new Set(release.mediaIds).size !== release.mediaIds.length)) ||
      (release.generateShaders !== undefined && typeof release.generateShaders !== 'boolean') ||
      typeof release.version !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(release.version) ||
      !Array.isArray(files) || files.some(file => !file || !runtimeFiles.includes(file.name) ||
        !Number.isSafeInteger(file.size) || file.size <= 0 || file.size > 128 * 1024 ** 2 ||
        typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256)) ||
      new Set(files.map(file => file.name)).size !== files.length ||
      !requiredRuntime.every(name => files.some(file => file.name === name))) {
    throw new Error('The FNV-NX release manifest is invalid.');
  }
  return release;
}

export async function releaseFiles(release, fetchFile = fetch) {
  const output = [];
  for (const { name, size, sha256 } of release.files) {
    const response = await fetchFile(`./release/${encodeURIComponent(release.version)}/${name}`);
    if (!response.ok) throw new Error(`Could not download ${name} for ${release.version}.`);
    const bytes = await response.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map(byte => byte.toString(16).padStart(2, '0')).join('');
    if (bytes.byteLength !== size || hash !== sha256) throw new Error(`Download of ${name} failed verification.`);
    output.push(blobFile(new Blob([bytes]), name));
  }
  return output;
}
