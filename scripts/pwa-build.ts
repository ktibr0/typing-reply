import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import type { Plugin } from 'vite';

// Use the same Ministry seal as the page, rasterized at the target resolution.
async function icons(dir: string) {
  const svg = await readFile(join(dir, 'favicon.svg'), 'utf8');
  const sizes = { 'icon-192.png': 192, 'icon-512.png': 512, 'maskable-512.png': 512, 'apple-touch-icon.png': 180 };
  for (const [name, size] of Object.entries(sizes)) {
    const canvas = createCanvas(size, size);
    const c = canvas.getContext('2d');
    const side = name.startsWith('maskable') ? 400 : size;
    const inset = (size - side) / 2;
    if (name.startsWith('maskable') || name.startsWith('apple')) {
      c.fillStyle = '#192d43';
      c.fillRect(0, 0, size, size);
    }
    const source = svg.replace('<svg ', `<svg width="${side}" height="${side}" `);
    c.drawImage(await loadImage(Buffer.from(source)), inset, inset, side, side);
    await writeFile(join(dir, name), canvas.toBuffer('image/png'));
  }
  return Object.keys(sizes);
}

// writeBundle sees the final HTML and all hashed lazy chunks, not just the entry module.
export function offlineBuild(): Plugin {
  return {
    name: 'ministry-offline',
    apply: 'build',
    async writeBundle(options, bundle) {
      if (!options.dir) throw new Error('An output directory is required for offline mode');
      const dir = options.dir;
      const files = [
        'index.html', 'manifest.webmanifest', 'favicon.svg', 'evolution.png', ...await icons(dir),
        ...Object.keys(bundle).filter(file => /\.(js|css|woff2)$/.test(file)),
        ...(await readdir(join(dir, 'sounds'))).filter(name => name.endsWith('.mp3')).map(name => 'sounds/' + name),
      ].sort();
      const worker = await readFile('scripts/offline-worker.js', 'utf8');
      const hash = createHash('sha256').update(worker);
      for (const file of files) hash.update(file).update(await readFile(join(dir, file)));
      const version = hash.digest('hex').slice(0, 20);
      const header = `const VERSION = "${version}";\nconst FILES = ${JSON.stringify(files)};\n`;
      await writeFile(join(dir, 'sw.js'), header + worker);
    },
  };
}
