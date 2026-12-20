import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '../dist');
const read = path => readFile(join(root, path));
function localPath(value) {
  assert.equal(typeof value, 'string');
  assert.ok(!value.includes('..'), 'Asset must stay within dist');
  return value.replace(/^(?:\.\/|\/)+/, '');
}
async function png(path, size) {
  const data = await read(localPath(path));
  assert.deepEqual(data.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), `${path} must be PNG`);
  assert.equal(data.toString('ascii', 12, 16), 'IHDR');
  assert.equal(data.readUInt32BE(16), size, `${path} width`);
  assert.equal(data.readUInt32BE(20), size, `${path} height`);
}
async function files(dir) {
  const entries = await readdir(join(root, dir), { withFileTypes: true });
  return (await Promise.all(entries.map(entry => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? files(path) : [path];
  }))).flat();
}
const manifest = JSON.parse(await read('manifest.webmanifest'));
assert.equal(manifest.name, 'Министерство письменности');
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.scope, './');
assert.equal(manifest.start_url, './');
for (const size of [192, 512]) {
  const icon = manifest.icons.find(icon => icon.sizes?.split(/\s+/).includes(`${size}x${size}`));
  assert.ok(icon, `Missing ${size}px icon`);
  await png(icon.src, size);
}
const maskable = manifest.icons.filter(icon => icon.purpose?.split(/\s+/).includes('maskable'));
assert.ok(maskable.length > 0, 'Missing maskable icon');
for (const icon of maskable) {
  const size = Number(icon.sizes?.split('x')[0]);
  assert.ok(size >= 192, 'Maskable icon must be at least 192px');
  await png(icon.src, size);
}
const html = (await read('index.html')).toString();
const links = [...html.matchAll(/<link\b[^>]*>/gi)].map(match => match[0]);
const attribute = (tag, name) => tag.match(new RegExp(`\\b${name}=["']([^"']+)["']`, 'i'))?.[1];
assert.ok(links.some(link => attribute(link, 'rel') === 'manifest' && localPath(attribute(link, 'href')) === 'manifest.webmanifest'), 'Missing manifest link');
const apple = links.find(link => attribute(link, 'rel') === 'apple-touch-icon');
assert.ok(apple, 'Missing apple-touch-icon');
await png(attribute(apple, 'href'), 180);
const sw = (await read('sw.js')).toString();
const list = sw.match(/^const FILES = (\[.*\]);$/m);
assert.ok(list, 'Missing offline file list');
const cached = new Set(JSON.parse(list[1]));
for (const path of cached) assert.ok((await read(localPath(path))).length, `Empty asset: ${path}`);
const assets = (await files('assets')).filter(path => /\.(?:js|css|woff2)$/.test(path));
const sounds = (await files('sounds')).filter(path => /\.mp3$/.test(path));
assert.ok(assets.length > 0, 'Missing build assets');
assert.ok(sounds.length > 0, 'Missing sounds');
for (const path of ['index.html', 'manifest.webmanifest', 'favicon.svg', 'evolution.png',
  ...manifest.icons.map(icon => localPath(icon.src)), localPath(attribute(apple, 'href')), ...assets, ...sounds]) {
  assert.ok(cached.has(path), `Missing offline asset: ${path}`);
}
const scripts = assets.filter(path => path.endsWith('.js'));
const client = html + (await Promise.all(scripts.map(async path => (await read(path)).toString()))).join('\n');
assert.ok(client.includes('serviceWorker') && client.includes('sw.js'), 'Missing service worker registration');
console.log(`PWA checks passed: icons, manifest, registration, ${cached.size} offline assets`);
