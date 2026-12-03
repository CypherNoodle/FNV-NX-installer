import { blobFile } from './install.js';

export async function generateShaderFiles(game, version, log) {
  const { gameContainers, sha256 } = await import('./shader-tools/lib/sources.js');
  const base = `./release/${encodeURIComponent(version)}/`;
  async function download(path) {
    const response = await fetch(base + path);
    if (!response.ok) throw new Error(`Shader inputs: ${path} (HTTP ${response.status}).`);
    return new Uint8Array(await response.arrayBuffer());
  }
  const records = JSON.parse(new TextDecoder().decode(await download('shader-sources.json')));
  const inputs = await gameContainers(game, null, { records: records.files }, null);
  const [header, variants, ...runtime] = await Promise.all([
    download('shader_common.h'),
    download('variants.txt'),
    ...records.runtime.map(async ({ name, sha256: expected }) => {
      if (!/^(ps|vs)_[0-9a-f]{16}\.bin$/.test(name)) throw new Error('Invalid runtime shader name.');
      const bytes = await download(`runtime/${name}`);
      if (await sha256(bytes) !== expected) throw new Error(`Runtime shader ${name} failed verification.`);
      return bytes;
    }),
  ]);
  inputs.push(...runtime);
  const worker = new Worker(new URL('./shader-build-worker.js', import.meta.url), { type: 'module' });
  try {
    const result = await new Promise((resolve, reject) => {
      worker.onerror = event => reject(new Error(event.message || 'Could not start the shader compiler.'));
      worker.onmessage = ({ data }) => {
        if (data.status) log(data.status);
        else if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.postMessage({ inputs, header, variants }, [...inputs.map(item => item.buffer), header.buffer, variants.buffer]);
    });
    return Object.entries(result.files).map(([name, bytes]) => blobFile(new Blob([bytes]), name));
  } finally {
    worker.terminate();
  }
}
