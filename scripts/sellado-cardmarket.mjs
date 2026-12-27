// ArtDeck · precios de producto sellado de Cardmarket (Europa, en euros).
//
// Lo ejecuta GitHub Actions una vez al día (.github/workflows/sellado-cardmarket.yml), gratis.
// Descarga la guía de precios pública de Cardmarket, se queda solo con el producto sellado
// (sobres, cajas, ETB, blísteres, latas, barajas…), lo resume y lo envía a tu servidor de
// Cloudflare, que lo guarda para la app. No guarda nada en el repositorio.
//
// Variables (secretos del repositorio en GitHub, nunca en el código):
//   ARTDECK_SERVIDOR  la dirección de tu servidor (https://artdeck-precios.TU-NOMBRE.workers.dev)
//   ARTDECK_CLAVE     la misma clave que pusiste en el servidor como CM_CLAVE
//
// Uso local para probar: node scripts/sellado-cardmarket.mjs --solo-archivo salida/

import { mkdir, writeFile } from 'node:fs/promises';

const CM = 'https://downloads.s3.cardmarket.com/productCatalog';
const TCG = 'https://tcgcsv.com/tcgplayer';
const UA = 'ArtDeck/1.5 (app personal de coleccion de cartas)';
const GAMES = [
  { juego: 'pokemon', id: 6 },
  { juego: 'onepiece', id: 18 },
];

// Categorías de Cardmarket que no son producto sellado de verdad (monedas, lotes de cartas sueltas, sets de cartas).
const SKIP_CATEGORY = /coins|\blots?\b|pcg set/i;

async function getJson(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (res.ok) return await res.json();
      if (res.status < 500) throw new Error(`${url}: ${res.status}`);
    } catch (e) {
      if (i === 2) throw e;
    }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  throw new Error(`${url}: sin respuesta`);
}

const norm = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bex\b/g, '')
    .replace(/[^a-z0-9]+/g, '');

/** Idioma marcado en el nombre del producto, si lo hay. */
function langFromName(name, juego) {
  if (/\((non-english|japanese)\)/i.test(name) || /\bJP\b/.test(name)) return 'ja';
  if (/asia region/i.test(name)) return 'otro'; // edición asiática: ni la inglesa ni la japonesa
  if (/chinese|\b[ST]-Ch\b|gem pack/i.test(name)) return 'zh';
  if (/\bkorean\b/i.test(name)) return 'ko';
  if (/\bthai\b|\bindonesian\b/i.test(name)) return 'otro';
  if (juego === 'onepiece' && /\bfrench\b/i.test(name)) return 'fr';
  return undefined;
}

/** Nombre de la expansión a partir de los nombres de sus productos. */
function expansionName(names) {
  const strip = (n) => n.replace(/\s*\((non-english|japanese|english version)\)\s*/gi, ' ').trim();
  const clean = names.map(strip);
  const pick = (re) => {
    const found = clean.map((n) => re.exec(n)?.[1]).filter(Boolean);
    return found.sort((a, b) => a.length - b.length)[0];
  };
  const base =
    pick(/^(.+?)\s+(?:JP\s+)?Booster$/) ??
    pick(/^(.+?)\s+(?:JP\s+)?Booster Box$/) ??
    pick(/^(.+?)\s+(?:JP\s+)?Elite Trainer Box$/) ??
    pick(/^(.+?):\s/);
  const generic = (n) => !n || /^(starter deck|ultimate deck|booster|deck|set)$/i.test(n.trim());
  if (base && !generic(base)) return base.replace(/\s+JP$/, '');
  // Prefijo común (por palabras) o, si no, el nombre más corto.
  const words = clean.map((n) => n.split(/\s+/));
  const common = [];
  for (let i = 0; words.every((w) => w[i] && w[i] === words[0][i]); i++) common.push(words[0][i]);
  const prefix = common
    .join(' ')
    .replace(/[\s:–-]+$/, '')
    .replace(/\s+(JP\s+)?Booster$/, '');
  return prefix.length >= 4 && !generic(prefix) ? prefix : clean.sort((a, b) => a.length - b.length)[0].replace(/""/g, '"');
}

const r2 = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0);

async function build({ juego, id }) {
  const [list, guide] = await Promise.all([
    getJson(`${CM}/productList/products_nonsingles_${id}.json`),
    getJson(`${CM}/priceGuide/price_guide_${id}.json`),
  ]);
  const prices = new Map();
  for (const g of guide.priceGuides ?? []) prices.set(g.idProduct, g);

  // Pokémon: qué expansiones son japonesas, comparando con las listas de TCGplayer (inglés y japonés).
  let enNames = new Set();
  let jaNames = new Set();
  if (juego === 'pokemon') {
    const [en, ja] = await Promise.all([getJson(`${TCG}/3/groups`), getJson(`${TCG}/85/groups`)]);
    const base = (g) => norm(String(g.name).replace(/^[^:]{1,12}:\s*/, ''));
    enNames = new Set((en.results ?? []).map(base));
    jaNames = new Set((ja.results ?? []).map(base));
  }

  const byExp = new Map();
  for (const p of list.products ?? []) {
    if (SKIP_CATEGORY.test(p.categoryName ?? '')) continue;
    const g = prices.get(p.idProduct);
    if (!g || !(r2(g.trend) || r2(g.avg) || r2(g.low))) continue;
    const e = byExp.get(p.idExpansion) ?? [];
    e.push({ p, g });
    byExp.set(p.idExpansion, e);
  }

  const exps = [];
  const prods = [];
  for (const [expId, items] of byExp) {
    const name = expansionName(items.map((x) => x.p.name));
    const date = items
      .map((x) => String(x.p.dateAdded ?? '').slice(0, 10))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d > '2007-01-01')
      .sort()[0];
    // Idioma de la expansión: Pokémon japonesa si solo existe en la lista japonesa de TCGplayer.
    let expLang = juego === 'pokemon' ? 'eu' : 'en';
    if (juego === 'pokemon') {
      const n = norm(name);
      if (jaNames.has(n) && !enNames.has(n)) expLang = 'ja';
      // Expansiones chinas de Cardmarket: códigos tipo «CSV9C:», «CBB5C:», «CSVH4C» o «S-Ch» en el nombre.
      if (/^C[A-Z]{1,4}[0-9.]*[A-Za-z]?C\b|\bS-Ch\b|\bT-Ch\b|chinese/i.test(name)) expLang = 'zh';
    }
    exps.push([expId, name, date ?? '']);
    for (const { p, g } of items) {
      const lang = expLang === 'zh' ? 'zh' : (langFromName(p.name, juego) ?? expLang);
      prods.push([p.idProduct, expId, p.name, String(p.categoryName ?? '').replace(/^(Pokémon|One Piece)\s+/, ''), lang, r2(g.trend), r2(g.avg), r2(g.low), r2(g.avg30)]);
    }
  }
  exps.sort((a, b) => b[2].localeCompare(a[2]) || b[0] - a[0]);
  return {
    v: 1,
    juego,
    fuente: 'cardmarket',
    fecha: guide.createdAt ?? new Date().toISOString(),
    // exps: [id, nombre, fecha]; prods: [id, expansión, nombre, categoría, idioma, tendencia, media, mínimo, media 30 días]
    exps,
    prods,
  };
}

// --- Códigos de barras (una vez por semana, o al lanzarlo a mano) -------------------------
// TCGplayer guarda el código UPC/EAN de mucho producto sellado. Con esta lista, la app reconoce
// una caja o un ETB al escanear su código de barras. Son unas 750 consultas a tcgcsv, por eso
// solo se hace los lunes (o cuando lo lanzas tú con «Run workflow»).

const TCG_CATS = [
  { cat: 'pokemon', id: 3 },
  { cat: 'onepiece', id: 68 },
  { cat: 'pokemon-jp', id: 85 },
];

async function buildBarcodes() {
  const codes = {};
  for (const { cat, id } of TCG_CATS) {
    const groups = (await getJson(`${TCG}/${id}/groups`)).results ?? [];
    const queue = [...groups];
    const worker = async () => {
      while (queue.length) {
        const g = queue.shift();
        try {
          const products = (await getJson(`${TCG}/${id}/${g.groupId}/products`)).results ?? [];
          for (const p of products) {
            const ext = Array.isArray(p.extendedData) ? p.extendedData : [];
            if (ext.some((e) => e.name === 'Number' || e.name === 'Rarity')) continue; // carta suelta
            const upc = ext.find((e) => e.name === 'UPC')?.value;
            const digits = String(upc ?? '').replace(/\D/g, '');
            if (digits.length < 8 || digits.length > 14) continue;
            const code = digits.length === 12 ? `0${digits}` : digits;
            // Si dos productos comparten código (blísteres con distinta carta), se queda el primero.
            if (!codes[code]) codes[code] = [cat, g.groupId, p.productId, String(p.name).slice(0, 140), String(g.name).slice(0, 100)];
          }
        } catch {
          /* una expansión que falla no para el resto */
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }
  return { v: 1, juego: 'codigos', fecha: new Date().toISOString(), c: codes };
}

async function send(server, key, juego, parte, payload) {
  const res = await fetch(`${server}/sellado/cm/subir?juego=${juego}&parte=${parte}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'User-Agent': UA },
    body: payload,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}: ${text.slice(0, 200)}`);
  console.log(`  ${juego} · ${parte} enviado al servidor`);
}

async function main() {
  const outDir = process.argv[2] === '--solo-archivo' ? process.argv[3] || 'salida' : null;
  const server = (process.env.ARTDECK_SERVIDOR || '').replace(/\/+$/, '');
  const key = process.env.ARTDECK_CLAVE || '';
  if (!outDir && (!/^https:\/\/[a-z0-9.-]+$/i.test(server) || key.length < 24)) {
    throw new Error('Faltan los secretos ARTDECK_SERVIDOR y ARTDECK_CLAVE (mínimo 24 caracteres) en GitHub.');
  }
  for (const game of GAMES) {
    const data = await build(game);
    const body = JSON.stringify(data);
    console.log(`${game.juego}: ${data.exps.length} expansiones, ${data.prods.length} productos, ${Math.round(body.length / 1024)} KB`);
    // Para los avisos del servidor: solo el precio de referencia de cada producto (tendencia, media o mínimo).
    const prices = JSON.stringify({ fecha: data.fecha, p: Object.fromEntries(data.prods.map((x) => [x[0], x[5] || x[6] || x[7]])) });
    if (outDir) {
      await mkdir(outDir, { recursive: true });
      await writeFile(`${outDir}/cm-${game.juego}.json`, body);
      await writeFile(`${outDir}/cm-${game.juego}-precios.json`, prices);
      continue;
    }
    await send(server, key, game.juego, 'catalogo', body);
    await send(server, key, game.juego, 'precios', prices);
  }
  const manual = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  if (outDir || manual || new Date().getUTCDay() === 1 || process.env.ARTDECK_CODIGOS === '1') {
    const data = await buildBarcodes();
    const body = JSON.stringify(data);
    console.log(`códigos de barras: ${Object.keys(data.c).length}, ${Math.round(body.length / 1024)} KB`);
    if (outDir) await writeFile(`${outDir}/cm-codigos.json`, body);
    else await send(server, key, 'codigos', 'catalogo', body);
  }
}

main().catch((e) => {
  console.error(String(e?.message || e));
  process.exit(1);
});
