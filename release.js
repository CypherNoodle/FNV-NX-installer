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
  const files = release.files;
  if (release.format !== 1 || release.target !== '425307E0-4AC955AA-TU5' ||
      (release.generateShaders !== undefined && typeof release.generateShaders !== 'boolean') ||
      typeof release.version !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(release.version) ||
      !Array.isArray(files) || new Set(files.map(file => file.name)).size !== files.length ||
      !requiredRuntime.every(name => files.some(file => file.name === name)) ||
      files.some(({ name, size, sha256 }) => !runtimeFiles.includes(name) ||
        !Number.isSafeInteger(size) || size <= 0 || size > 128 * 1024 ** 2 || !/^[a-f0-9]{64}$/.test(sha256))) {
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
