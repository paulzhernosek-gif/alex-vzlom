/**
 * Сборка production-версии статики:
 *   1) css/fonts.css, css/styles.css → css/*.min.css (lightningcss)
 *   2) js/config.js, js/main.js     → js/*.min.js  (esbuild)
 *   3) Чистая папка dist/ только с файлами сайта (без node_modules, README и исходников)
 * Запуск: npm run build
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform as transformCss } from 'lightningcss';
import { transform as transformJs } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const cssTargets = {
  chrome: 100 << 16,
  safari: (15 << 16) | (4 << 8),
  firefox: 100 << 16,
  edge: 100 << 16
};
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} КБ`;

for (const name of ['fonts', 'styles']) {
  const src = path.join(root, 'css', `${name}.css`);
  const dest = path.join(root, 'css', `${name}.min.css`);
  const code = fs.readFileSync(src);
  const { code: out } = transformCss({ filename: `${name}.css`, code, minify: true, targets: cssTargets });
  fs.writeFileSync(dest, out);
  console.log(`css/${name}.css → css/${name}.min.css: ${kb(code.length)} → ${kb(out.length)}`);
}

for (const name of ['config', 'main']) {
  const src = path.join(root, 'js', `${name}.js`);
  const dest = path.join(root, 'js', `${name}.min.js`);
  const code = fs.readFileSync(src, 'utf8');
  const { code: out } = await transformJs(code, { minify: true, target: ['es2020', 'safari15'], legalComments: 'none' });
  fs.writeFileSync(dest, out);
  console.log(`js/${name}.js → js/${name}.min.js: ${kb(Buffer.byteLength(code))} → ${kb(Buffer.byteLength(out))}`);
}

/* Чистая папка dist/ для деплоя на GitHub Pages */
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'css'), { recursive: true });
fs.mkdirSync(path.join(dist, 'js'), { recursive: true });

for (const file of ['index.html', 'privacy.html', 'robots.txt', 'sitemap.xml', 'site.webmanifest', 'favicon.svg', 'apple-touch-icon.png', '.nojekyll', 'google9471075181899f48.html']) {
  fs.copyFileSync(path.join(root, file), path.join(dist, file));
}
for (const file of ['fonts.min.css', 'styles.min.css']) {
  fs.copyFileSync(path.join(root, 'css', file), path.join(dist, 'css', file));
}
for (const file of ['config.min.js', 'main.min.js']) {
  fs.copyFileSync(path.join(root, 'js', file), path.join(dist, 'js', file));
}
fs.cpSync(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
console.log('dist/ готова к публикации');
