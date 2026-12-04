import { blobFile } from './install.js';

export async function generateShaderFiles(game, version, nro, log) {
  const { gameContainers, sha256 } = await import('./shader-tools/lib/sources.js');
  const base = `./release/${encodeURIComponent(version)}/`;
  async function download(path) {
    const response = await fetch(base + path);
    if (!response.ok) throw new Error(`Shader inputs: ${path} (HTTP ${response.status}).`);
    return new Uint8Array(await response.arrayBuffer());
  }
  const records = JSON.parse(new TextDecoder().decode(await download('shader-sources.json')));
  const inputs = await gameContainers(game, null, { records: records.files }, null);
  const [header, variants] = await Promise.all([
    download('shader_common.h'),
    download('variants.txt'),
  ]);
  let runtime = [];
  if (records.runtimeFromNro) {
    const { nroShaders } = await import('./shader-tools/lib/nro.js');
    const embedded = nroShaders(await nro.read(0, nro.size));
    const expected = new Set(records.runtimeFromNro);
    if (expected.size !== records.runtimeFromNro.length || embedded.size !== expected.size ||
        [...expected].some(name => !embedded.has(name))) {
      throw new Error('The NRO does not contain the runtime shaders listed in the manifest.');
    }
    runtime = [...embedded];
  } else {
    const fixtures = await Promise.all(records.runtime.map(async ({ name, sha256: expected }) => {
      if (!/^(ps|vs)_[0-9a-f]{16}\.bin$/.test(name)) throw new Error('Invalid runtime shader name.');
      const bytes = await download(`runtime/${name}`);
      if (await sha256(bytes) !== expected) throw new Error(`Runtime shader ${name} failed verification.`);
      return bytes;
    }));
    inputs.push(...fixtures);
  }
  const worker = new Worker(new URL('./shader-build-worker.js', import.meta.url), { type: 'module' });
  try {
    const result = await new Promise((resolve, reject) => {
      worker.onerror = event => reject(new Error(event.message || 'Could not start the shader compiler.'));
      worker.onmessage = ({ data }) => {
        if (data.status) log(data.status);
        else if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.postMessage({ inputs, header, variants, runtime }, [
        ...inputs.map(item => item.buffer), ...runtime.map(([, bytes]) => bytes.buffer), header.buffer, variants.buffer,
      ]);
    });
    return Object.entries(result.files).map(([name, bytes]) => blobFile(new Blob([bytes]), name));
  } finally {
    worker.terminate();
  }
}
