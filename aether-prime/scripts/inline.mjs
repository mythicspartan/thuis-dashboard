// Maakt van de Vite-build één zelfstandig HTML-bestand (dist/aether-prime.html).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
let html = readFileSync(join(dist, 'index.html'), 'utf8');
const scripts = [];
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, src) => {
  scripts.push(readFileSync(join(dist, src), 'utf8').replaceAll('</script', '<\\/script'));
  return '';
});
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, href) => {
  return `<style>${readFileSync(join(dist, href), 'utf8')}</style>`;
});
html = html.replace('</body>', () => scripts.map((s) => `<script type="module">${s}</script>`).join('') + '</body>');
writeFileSync(join(dist, 'aether-prime.html'), html);
console.log(`dist/aether-prime.html (${(html.length / 1024).toFixed(0)} kB)`);
