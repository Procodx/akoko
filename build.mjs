// npm install && npm run build  ->  writes one self-contained index.html
import { build } from 'esbuild'; import { readFileSync as r, writeFileSync as w } from 'node:fs';
const out = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2021', legalComments: 'none' })).outputFiles[0].text;
const f = (p) => r('node_modules/' + p).toString('base64');
const face = (n, p, wt) => `@font-face{font-family:${n};font-weight:${wt};font-display:swap;src:url(data:font/woff2;base64,${f(p)}) format("woff2")}`;
const css = face('Danfo', '@fontsource-variable/danfo/files/danfo-latin-elsh-normal.woff2', '400') + '\n' + face('"Familjen Grotesk Variable"', '@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2', '400 700');
let h = r('src/index.html', 'utf8'); h = h.replace('/*FONTS*/', () => css).replace('/*BUNDLE*/', () => out.replace(/<\/script/g, '<\\/script'));
w('index.html', h); console.log('index.html', (h.length/1024|0) + ' KB');
