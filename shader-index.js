// BDKI v1 index for a BDKC v1 cache. Layout matches the port's CacheIndexHead.
export function indexCache(cache) {
  const input = new DataView(cache.buffer, cache.byteOffset, cache.byteLength);
  if (cache.length < 24 || input.getUint32(0, false) !== 0x42444b43 || input.getUint32(4, true) !== 1) {
    throw new Error('Invalid DKSH cache header.');
  }
  let at = 24;
  const records = [];
  while (at < cache.length) {
    if (at + 12 > cache.length) throw new Error('Truncated DKSH cache record.');
    const key = input.getBigUint64(at, true);
    const size = input.getUint32(at + 8, true);
    const offset = at + 12;
    if (size < 4 || size >= 2 ** 24 || offset + size > cache.length ||
        input.getUint32(offset, false) !== 0x444b5348 || offset >= 2 ** 40) {
      throw new Error('Invalid DKSH cache record.');
    }
    records.push({ key, size, offset });
    at = offset + size;
  }
  if (!records.length) throw new Error('The DKSH cache is empty.');
  const bytes = new Uint8Array(80 + records.length * 16);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x42444b49, false);
  view.setUint32(4, 1, true);
  bytes.set(cache.subarray(8, 24), 8);
  const first = records[0], last = records.at(-1);
  [cache.length, records.length, first.key, last.key, first.offset, last.offset].forEach((word, i) =>
    view.setBigUint64(24 + i * 8, BigInt(word), true));
  view.setUint32(72, first.size, true);
  view.setUint32(76, last.size, true);
  records.forEach(({ key, size, offset }, i) => {
    view.setBigUint64(80 + i * 16, key, true);
    view.setBigUint64(88 + i * 16, BigInt(offset) | (BigInt(size) << 40n), true);
  });
  return bytes;
}
