import { build } from 'esbuild';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';

// shadcn writes into the configured components alias. Local originals live separately.
const root = resolve('admin/oru/components');
const files = existsSync(root) ? readdirSync(root, { recursive: true }) : [];
function visual(name) {
  const installed = files.filter((file) =>
    new RegExp('^' + name + '(?:-tw)?\\.[jt]sx?$', 'i').test(basename(file)),
  );
  if (installed.length > 1)
    throw Error('Multiple ' + name + ' components found. Keep a single variant under ' + root);
  const entry = installed[0] ? resolve(root, installed[0]) : resolve('admin/oru/visuals', name + '.jsx');
  console.log(name, entry);
  return entry;
}
const globe = visual('Globe');
const watercolor = visual('Watercolor');
await build({
  entryPoints: ['admin/oru/main.jsx'],
  bundle: true,
  minify: true,
  jsx: 'automatic',
  alias: { '@oru/globe': globe, '@oru/watercolor': watercolor, '@': resolve('admin/oru') },
  loader: { '.woff2': 'file' },
  outfile: 'dist/ui/oru.js',
  footer:
    globe === resolve('admin/oru/visuals/Globe.jsx')
      ? {
          js:
            '/* world-atlas and topojson-client\n' +
            ['world-atlas', 'topojson-client']
              .map((name) => readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
              .join('\n') +
            '*/',
        }
      : {},
});
