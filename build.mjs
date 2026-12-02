// Rebuild js/app.bundle.js from src/ (needs: npm i esbuild). Not needed to run the app.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

await build({ entryPoints: ['src/app.js'], bundle: true, format: 'iife', outfile: 'js/app.bundle.js', target: 'es2020' });

// Cache-buster: stamp the bundle + stylesheet URLs in index.html with the
// app version, so a new release is never hidden behind a stale browser
// cache (the version number in Settings/Account only helps once the new
// bundle itself is actually loaded).
const m = /APP_VERSION\s*=\s*'([^']+)'/.exec(readFileSync('src/app.js', 'utf8'));
const v = m ? m[1] : '0';
let html = readFileSync('index.html', 'utf8');
html = html.replace(/js\/app\.bundle\.js(\?v=[^"']*)?/g, `js/app.bundle.js?v=${v}`);
html = html.replace(/css\/styles\.css(\?v=[^"']*)?/g, `css/styles.css?v=${v}`);
writeFileSync('index.html', html);
console.log('index.html stamped v' + v);
