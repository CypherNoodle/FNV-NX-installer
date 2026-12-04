// A raw-content Zstandard dictionary from the user's translated shader text.
// Sample the middle of each shader so the dictionary covers shader bodies
// across the pack, without repeating the shared GLSL header.
export function shaderDictionary(shaders) {
  const limit = 64 * 1024;
  if (!shaders.length) throw new Error('Cannot build a dictionary without shaders.');
  const stride = Math.max(1, Math.floor(limit / shaders.length));
  const bytes = new Uint8Array(limit);
  let offset = 0;
  for (const { glsl } of shaders) {
    const length = Math.min(stride, glsl.length, limit - offset);
    const start = Math.floor((glsl.length - length) / 2);
    bytes.set(glsl.subarray(start, start + length), offset);
    offset += length;
  }
  return bytes.subarray(0, offset);
}
