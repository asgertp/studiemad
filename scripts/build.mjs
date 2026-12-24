// Bygger den statiske udgave af Studiemad til GitHub Pages i mappen _site.
// Appens filer, den kode, telefonen selv kører (lib), og tilbudsfilen fra update.mjs.
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const site = path.join(root, '_site');

// Kode, der kan køre både på computeren og på telefonen. Den må ikke bruge filer eller pakker
const LIB = [
  'aisles.js', 'bargains.js', 'catalog.js', 'cuisines.js', 'easy.js', 'errors.js', 'freeplan.js', 'guides.js',
  'guides-1.js', 'guides-2.js', 'guides-3.js', 'guides-4.js', 'prices.js', 'recipes.js', 'retter-4.js', 'retter-5.js', 'storage.js',
];

fs.rmSync(site, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), site, { recursive: true });
fs.mkdirSync(path.join(site, 'lib'));
for (const file of LIB) {
  const code = fs.readFileSync(path.join(root, file), 'utf8');
  for (const [, spec] of code.matchAll(/^import .* from '([^']+)';$/gm)) {
    if (!spec.startsWith('./') || !LIB.includes(spec.slice(2))) throw new Error(`${file} bruger ${spec}, som ikke kan køre på telefonen`);
  }
  fs.writeFileSync(path.join(site, 'lib', file), code);
}

// Siden får besked om, at der ikke er nogen server
const index = path.join(site, 'index.html');
const html = fs.readFileSync(index, 'utf8');
const tag = '<script type="module" src="app.js"></script>';
if (!html.includes(tag)) throw new Error('index.html mangler app.js');
fs.writeFileSync(index, html.replace(tag, `<script>globalThis.STUDIEMAD_STATIC = true;</script>\n${tag}`));

fs.mkdirSync(path.join(site, 'data'));
fs.copyFileSync(path.join(root, 'data', 'tilbud.json'), path.join(site, 'data', 'tilbud.json'));
// Ingen Jekyll-behandling på GitHub Pages
fs.writeFileSync(path.join(site, '.nojekyll'), '');
console.log('Siden er bygget i _site');
