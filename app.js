import { blobFile, directoryFiles, discFiles, makePlan, packageSize, titleUpdateFiles, writePackage } from './install.js';
import { bundlesShaders, loadRelease, releaseFiles, shaderFiles } from './release.js';
import { editions } from './editions.js';

const el = (id) => document.getElementById(id);
el('supported-media').textContent = [...editions].map(([id, edition]) =>
  edition.experimental ? `${id} (experimental)` : id).join(' · ');
const selected = {};
let release;
for (const [id, group, folder] of [
  ['iso', 'game', false], ['game', 'game', true], ['tu', 'update', false], ['update', 'update', true],
  ['port', 'port', true], ['shaders', 'port', false], ['dlc', 'dlc', false],
]) {
  el(id).addEventListener('change', (event) => {
    const files = Array.from(event.target.files);
    if (!files.length) return;
    selected[group] = { id, files };
    el(`${group}-selection`).textContent = folder
      ? `${files[0].webkitRelativePath.split('/')[0]} · ${files.length} files`
      : files.map(file => file.name).join(', ');
    if (group === 'dlc') el('clear-dlc').hidden = false;
    if (group === 'game') el('game-edition').hidden = true;
    if (group === 'port' && (release?.generateShaders || bundlesShaders(release))) el('clear-port').hidden = false;
    el('error').hidden = true;
  });
}

el('clear-dlc').addEventListener('click', () => {
  delete selected.dlc;
  el('dlc').value = '';
  el('dlc-selection').textContent = 'No DLC selected';
  el('clear-dlc').hidden = true;
});

el('clear-port').addEventListener('click', () => {
  delete selected.port;
  el('port').value = '';
  el('port-selection').textContent = bundlesShaders(release) ? 'Automatic release download' : 'Automatic shader build';
  el('clear-port').hidden = true;
  el('error').hidden = true;
});

function error(message) {
  el('error').textContent = message;
  el('error').hidden = false;
}

loadRelease().then(current => {
  if (!current) return;
  release = current;
  if (bundlesShaders(release)) {
    const download = el('release-download');
    const version = encodeURIComponent(release.version);
    download.href = `https://github.com/CypherNoodle/FNV-NX/releases/download/${version}/FNV-NX-${version}-installer-runtime.zip`;
    download.textContent = `Download the complete ${release.version} Switch build`;
    el('port-instructions').textContent = `The installer downloads FNV-NX ${release.version} and its optimized shader cache. You can also select an extracted build folder.`;
    if (selected.port) el('clear-port').hidden = false;
    else el('port-selection').textContent = 'Automatic release download';
    return;
  }
  if (release.generateShaders) {
    el('port-instructions').textContent = `The installer downloads FNV-NX ${release.version} and compiles shaders from your game. You can also choose a prepared build folder with its shader library.`;
    if (selected.port) el('clear-port').hidden = false;
    else el('port-selection').textContent = 'Automatic shader build';
    return;
  }
  el('port').closest('label').hidden = true;
  el('shader-pick').hidden = false;
  if (selected.port?.id === 'port') delete selected.port;
  el('port-instructions').textContent = `FNV-NX ${release.version} will be downloaded automatically. Select the locally prepared deko3d GLSL library and, optionally, its DKSH cache and index.`;
  el('port-selection').textContent = 'No shader files selected';
}).catch(failure => error(failure.message)).finally(() => {
  el('build').disabled = false;
});

el('build').addEventListener('click', async () => {
  el('error').hidden = true;
  const selection = { ...selected };
  const currentRelease = release;
  const required = (currentRelease?.generateShaders || bundlesShaders(currentRelease))
    ? ['game', 'update'] : ['game', 'update', 'port'];
  const missing = required.filter(group => !selection[group])
    .map(group => group === 'port' ? (currentRelease ? 'shader files' : 'build folder') : group);
  if (missing.length) return error(`Choose the ${missing.join(', ')} before creating the ZIP.`);
  if (!window.showSaveFilePicker) return error('Open this page in desktop Chrome or Edge over HTTPS or localhost.');
  const fieldsets = document.querySelectorAll('fieldset');
  el('build').disabled = true;
  fieldsets.forEach(field => { field.disabled = true; });
  el('progress').hidden = true;
  let stream;
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: 'FNV-NX-TU5.zip',
      types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }],
    });
    el('status').textContent = 'Checking game, title update and build files…';
    const manifestResponse = await fetch('game-files.json');
    if (!manifestResponse.ok) throw new Error('Could not load the game file manifest.');
    const manifest = await manifestResponse.json();
    const game = selection.game.id === 'iso' ? await discFiles(blobFile(selection.game.files[0]))
      : directoryFiles(selection.game.files);
    const update = selection.update.id === 'tu' ? await titleUpdateFiles(blobFile(selection.update.files[0]))
      : directoryFiles(selection.update.files);
    const port = selection.port?.id === 'port' ? directoryFiles(selection.port.files) : async ({ mediaId }) => {
      if (!(currentRelease.mediaIds ?? [currentRelease.target.split('-')[1]]).includes(mediaId)) {
        throw new Error(`The automatic build does not support Media ID ${mediaId}. Select a compatible build folder.`);
      }
      if (bundlesShaders(currentRelease)) {
        el('status').textContent = `Downloading FNV-NX ${currentRelease.version} and its shader cache…`;
        return releaseFiles(currentRelease);
      }
      if (currentRelease.generateShaders) {
        el('status').textContent = `Downloading FNV-NX ${currentRelease.version}…`;
        const runtime = await releaseFiles(currentRelease);
        const { generateShaderFiles } = await import('./shader-build.js');
        const shaders = await generateShaderFiles(game, currentRelease.version, runtime.find(file => file.path === 'fnv.nro'),
                                                  status => { el('status').textContent = status; });
        return [...runtime, ...shaders];
      }
      const shaders = selection.port.files.map(file => blobFile(file));
      if (shaders.some(file => !shaderFiles.includes(file.path.toLowerCase()))) {
        throw new Error('Choose only the deko3d GLSL library, DKSH cache and cache index.');
      }
      el('status').textContent = `Downloading FNV-NX ${currentRelease.version}…`;
      return [...await releaseFiles(currentRelease), ...shaders];
    };
    const entries = await makePlan({
      manifest, game, update, port,
      onEdition: ({ language, mediaId, updateVersion, updatePackage, experimental }) => {
        el('game-edition').textContent = `${language}${experimental ? ' (experimental, untested on Switch)' : ''} · Media ID ${mediaId} · TU5 ${updateVersion} (${updatePackage})`;
        el('game-edition').hidden = false;
      },
      dlc: (selection.dlc?.files ?? []).map(file => blobFile(file)),
    });
    stream = await handle.createWritable();
    el('progress').value = 0;
    el('progress').hidden = false;
    const size = (packageSize(entries) / 1024 ** 3).toFixed(2);
    await writePackage(entries, stream, (fraction, path) => {
      el('progress').value = fraction;
      el('status').textContent = `Writing ${size} GiB · ${Math.floor(fraction * 100)}% · ${path}`;
    });
    stream = undefined;
    el('status').textContent = 'ZIP ready. Extract its switch folder to the root of your SD card.';
  } catch (failure) {
    if (stream) await stream.abort().catch(() => {});
    el('progress').hidden = true;
    el('status').textContent = 'The ZIP was not saved.';
    if (failure.name !== 'AbortError') error(failure.message);
  } finally {
    el('build').disabled = false;
    fieldsets.forEach(field => { field.disabled = false; });
  }
});
