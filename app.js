import { blobFile, directoryFiles, discFiles, makePlan, packageSize, titleUpdateFiles, writePackage } from './install.js';

const el = (id) => document.getElementById(id);
const selected = {};
for (const [id, group, folder] of [
  ['iso', 'game', false], ['game', 'game', true], ['tu', 'update', false], ['update', 'update', true],
  ['port', 'port', true], ['dlc', 'dlc', false],
]) {
  el(id).addEventListener('change', (event) => {
    const files = Array.from(event.target.files);
    if (!files.length) return;
    selected[group] = { id, files };
    el(`${group}-selection`).textContent = folder
      ? `${files[0].webkitRelativePath.split('/')[0]} · ${files.length} files`
      : files.map(file => file.name).join(', ');
    if (group === 'dlc') el('clear-dlc').hidden = false;
    el('error').hidden = true;
  });
}

el('clear-dlc').addEventListener('click', () => {
  delete selected.dlc;
  el('dlc').value = '';
  el('dlc-selection').textContent = 'No DLC selected';
  el('clear-dlc').hidden = true;
});

function error(message) {
  el('error').textContent = message;
  el('error').hidden = false;
}

el('build').addEventListener('click', async () => {
  el('error').hidden = true;
  const missing = ['game', 'update', 'port'].filter(group => !selected[group]);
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
    const game = selected.game.id === 'iso' ? await discFiles(blobFile(selected.game.files[0]))
      : directoryFiles(selected.game.files);
    const update = selected.update.id === 'tu' ? await titleUpdateFiles(blobFile(selected.update.files[0]))
      : directoryFiles(selected.update.files);
    const entries = await makePlan({
      manifest, game, update, port: directoryFiles(selected.port.files),
      dlc: (selected.dlc?.files ?? []).map(file => blobFile(file)),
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
