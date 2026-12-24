// Henter de nyeste tilbudsaviser fra eTilbudsavis for alle butikker og opdaterer prishistorikken.
// Køres af GitHub hver 3. time. Skriver data/tilbud.json, som telefonen henter.
// Med --uden-hentning bruges de gemte tilbud, så siden kan bygges uden at spørge eTilbudsavis.
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
process.env.ETILBUDSAVIS ??= '1';
process.env.ETILBUDSAVIS_CACHE ??= path.join(root, 'data', 'etilbudsavis-cache.json');
process.env.PRISHISTORIK ??= path.join(root, 'data', 'prishistorik.json');

const { downloadMcp, leafletStatus, storeProgress, STORE_IDS } = await import('../etilbudsavis.js');
const { stores, isoDate } = await import('../offers.js');
const { recordPrices, priceState } = await import('../pricehistory.js');

const cacheFile = process.env.ETILBUDSAVIS_CACHE;
const readCache = () => { try { return JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { return null; } };
fs.mkdirSync(path.dirname(cacheFile), { recursive: true });

let warning = null;
if (!process.argv.includes('--uden-hentning')) {
  try {
    // Alle butikker hentes, så man kan vælge frit på telefonen. Kun nye aviser hentes igen
    await downloadMcp(readCache(), async (state) => fs.writeFileSync(cacheFile, JSON.stringify(state)), () => STORE_IDS);
  } catch (err) {
    console.error('eTilbudsavis:', err.message);
    warning = 'eTilbudsavis svarede ikke ved sidste opdatering, så nogle tilbud kan være gamle. Der prøves igen om 3 timer.';
  }
}

const cache = readCache();
if (!cache?.offers?.length) {
  console.error('Der er ingen tilbud at udgive.');
  process.exit(1);
}
const today = isoDate(new Date());
const offers = cache.offers.filter((o) => o.validTo >= today);
const status = storeProgress(cache, STORE_IDS);
recordPrices(offers, today, true);

const out = {
  updatedAt: cache.updatedAt,
  warning,
  stores: stores.map((s) => ({
    ...s,
    status: status[s.id] ?? null,
    leaflet: cache.leaflets?.[s.id] ? leafletStatus(cache.leaflets[s.id], today) : null,
  })),
  offers,
  prices: priceState(),
};
fs.writeFileSync(path.join(root, 'data', 'tilbud.json'), JSON.stringify(out));
console.log(`Udgiver ${offers.length} tilbud fra ${new Set(offers.map((o) => o.storeId)).size} butikker`);
