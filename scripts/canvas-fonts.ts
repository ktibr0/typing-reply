import { GlobalFonts } from '@napi-rs/canvas';
import { createRequire } from 'node:module';

// Keep Node frame measurements consistent with the fonts shipped to the browser.
const require = createRequire(import.meta.url);
for (const face of ['latin-400', 'latin-600', 'cyrillic-400', 'cyrillic-600']) {
  const file = require.resolve(`@fontsource/inter/files/inter-${face}-normal.woff2`);
  if (!GlobalFonts.registerFromPath(file, 'Inter')) throw new Error(`Could not load Inter ${face}`);
}
