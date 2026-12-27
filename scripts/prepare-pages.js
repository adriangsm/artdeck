// Prepara la carpeta generada para GitHub Pages:
// - GitHub Pages (Jekyll) ignora carpetas que empiezan por "_" y las llamadas
//   "node_modules", así que las renombramos y corregimos las rutas.
// - Añade .nojekyll (por si acaso) y 404.html para que funcionen los enlaces
//   directos a pantallas como /artdeck/coleccion.
const fs = require('fs');
const path = require('path');

const out = path.resolve(process.argv[2] || 'docs');
const renames = [
  ['_expo', 'expo'],
  [path.join('assets', 'node_modules'), path.join('assets', 'nm')],
];
const replacements = [
  ['/_expo/', '/expo/'],
  ['/assets/node_modules/', '/assets/nm/'],
];

for (const [from, to] of renames) {
  const src = path.join(out, from);
  if (fs.existsSync(src)) fs.renameSync(src, path.join(out, to));
}

// Archivos que empiezan por "_" (p. ej. __common-xxxx.js): también los ignora Jekyll.
const renameUnderscored = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) renameUnderscored(p);
    else if (e.name.startsWith('_')) {
      const next = 'r-' + e.name.replace(/^_+/, '');
      fs.renameSync(p, path.join(dir, next));
      replacements.push(['/' + e.name, '/' + next]);
    }
  }
};
renameUnderscored(out);

let changed = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|html|css|json|webmanifest)$/.test(e.name)) {
      const s = fs.readFileSync(p, 'utf8');
      let t = s;
      for (const [a, b] of replacements) t = t.split(a).join(b);
      if (t !== s) {
        fs.writeFileSync(p, t);
        changed++;
      }
    }
  }
};
walk(out);

// Service worker: lista de archivos de la app para que funcione sin conexión
// y una versión nueva en cada publicación (así se actualiza bien).
const swPath = path.join(out, 'sw.js');
if (fs.existsSync(swPath)) {
  const files = [];
  const list = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      const rel = path.relative(out, p).split(path.sep).join('/');
      if (e.isDirectory()) {
        if (rel !== 'ocr' && rel !== 'art') list(p);
      } else if (!/^(sw\.js|404\.html|\.nojekyll)$/.test(rel) && !/\.map$/.test(rel)) files.push(rel);
    }
  };
  list(out);
  const hash = require('crypto').createHash('sha256');
  for (const f of files.sort()) hash.update(f).update(fs.readFileSync(path.join(out, f)));
  const version = hash.digest('hex').slice(0, 12);
  const sw = fs
    .readFileSync(swPath, 'utf8')
    .replace("'__VERSION__'", JSON.stringify(version))
    .replace('self.__PRECACHE || []', JSON.stringify(files));
  fs.writeFileSync(swPath, sw);
  console.log(`Service worker: versión ${version}, ${files.length} archivos para usar sin conexión.`);
}

fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.copyFileSync(path.join(out, 'index.html'), path.join(out, '404.html'));
console.log(`Listo para GitHub Pages (${changed} archivo(s) corregidos).`);
