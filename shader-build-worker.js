import { compileVariants, makeGlsl, packageShaders, variantJobs } from './shader-tools/lib/build.js';
import { glslMaker, uamCompile, workerPool } from './shader-tools/lib/pool.js';
import { parseVariants } from './shader-tools/lib/variants.js';
import { zstdPacker } from './shader-tools/lib/zstd.js';
import createTranslator from './shader-tools/wasm/renut_hlsl.mjs';
import createZstd from './shader-tools/wasm/zstd.mjs';
import { shaderDictionary } from './shader-dictionary.js';
import { indexCache } from './shader-index.js';

const report = status => postMessage({ status });

self.onmessage = async ({ data: { inputs, header, variants, runtime } }) => {
  const workers = [];
  try {
    const cores = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    const glslCount = Math.max(1, Math.min(cores, 4, Math.floor((navigator.deviceMemory || 4) / 2)));
    const tool = (script, count) => Promise.all(Array.from({ length: count }, () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(`./shader-tools/${script}`, import.meta.url), { type: 'module' });
      workers.push(worker);
      worker.onerror = event => {
        const message = event.message || `Could not run ${script}.`;
        reject(new Error(message));
        postMessage({ error: message });
      };
      worker.addEventListener('message', () => resolve({
        post: (message, transfer) => worker.postMessage(message, transfer),
        onMessage: callback => worker.addEventListener('message', event => callback(event.data)),
      }), { once: true });
    })));

    report(`Starting shader translators on ${glslCount} workers…`);
    const [translator, glsl] = await Promise.all([
      createTranslator({ print: () => {}, printErr: () => {} }),
      tool('glsl_worker.js', glslCount),
    ]);
    const errors = [];
    const progress = (label, total) => value => {
      const done = Math.round(value * total);
      if (done % 20 === 0 || done === total) report(`${label} · ${done}/${total}`);
    };
    const result = await makeGlsl(inputs, translator, glslMaker(workerPool(glsl)), header, report,
                                  progress('Translating shaders', inputs.length), error => errors.push(error));
    for (const worker of workers.splice(0)) worker.terminate();
    if (result.failed || result.shaders.length !== inputs.length) {
      throw new Error(`Shader translation failed. ${errors.slice(0, 3).join('. ')}`);
    }
    const sources = new Map(result.shaders.map(shader => [
      shader.name.slice(0, 3).toLowerCase() + shader.name.slice(3).toUpperCase(), shader.glsl,
    ]));
    for (const [name, glsl] of runtime) {
      if (sources.has(name)) throw new Error(`Duplicate shader source ${name}.`);
      sources.set(name, glsl);
    }
    const { jobs, skipped } = variantJobs(parseVariants(new TextDecoder().decode(variants)), sources);
    if (skipped) throw new Error(`Missing source for ${skipped} shader variants.`);
    report(`Compiling ${jobs.length} shader variants…`);
    const uam = await tool('uam_worker.js', cores);
    const cache = await compileVariants(jobs, uamCompile(workerPool(uam)), cores, progress('Compiling DKSH', jobs.length));
    if (cache.failures.length) throw new Error(`DKSH compilation failed on ${cache.failures.length} variants.`);
    const packer = zstdPacker(await createZstd(), shaderDictionary(result.shaders));
    const library = packageShaders(result.shaders, packer);
    const index = indexCache(cache.cache);
    postMessage({ files: { 'deko3d_glsl.bin': library, 'deko3d_shaders.bin': cache.cache,
      'deko3d_shaders.bin.idx': index } }, [library.buffer, cache.cache.buffer, index.buffer]);
  } catch (error) {
    postMessage({ error: error.message || String(error) });
  } finally {
    for (const worker of workers) worker.terminate();
  }
};
