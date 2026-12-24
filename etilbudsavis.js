// Henter butikkernes aviser gennem eTilbudsavis' egen forbindelse (MCP), som giver hele aviser på få sekunder.
// Det er appens eneste kilde til tilbud. Slås til med ETILBUDSAVIS=1 i .env.
import fs from 'node:fs/promises';
import path from 'node:path';
import { selectedStores } from './selection.js';
import { cleanName, localDate, MAX_DAYS, offerSize, sizeText } from './vareinfo.js';

const DAY = 864e5;
const RETRY_AFTER = 60 * 60e3;
const AGENT = 'Mozilla/5.0 (compatible; privat-madplan/0.1)';

const STORES = {
  netto: 'netto', 'rema 1000': 'rema', lidl: 'lidl', føtex: 'foetex', bilka: 'bilka',
  '365discount': 'coop365', superbrugsen: 'superbrugsen', meny: 'meny', løvbjerg: 'loevbjerg',
  kvickly: 'kvickly', brugsen: 'brugsen', spar: 'spar', 'min købmand': 'minkoebmand', 'let-køb': 'letkoeb',
  nemlig: 'nemlig', 'wolt market': 'woltmarket', motatos: 'motatos',
};

export const STORE_IDS = [...new Set(Object.values(STORES))];

const cacheFile = () => process.env.ETILBUDSAVIS_CACHE ?? path.join(import.meta.dirname, 'etilbudsavis-cache.json');
export const enabled = () => process.env.ETILBUDSAVIS === '1';
const mcpUrl = () => process.env.ETILBUDSAVIS_MCP ?? 'https://etilbudsavis.dk/mcp';
/** Tilbuddene afhænger af stedet. Sendes til eTilbudsavis ved hver hentning. */
export const near = () => process.env.STUDIEMAD_BY ?? 'Aarhus';

/** Én forbindelse til eTilbudsavis' MCP-server. call(navn, argumenter) giver værktøjets svar. */
export async function connectMcp(url = mcpUrl()) {
  let session = null;
  let id = 0;
  const rpc = async (method, params, notify = false) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'User-Agent': AGENT, ...(session && { 'mcp-session-id': session }) },
      body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(!notify && { id: ++id }) }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok && !(notify && res.status === 202)) throw new Error(`eTilbudsavis' forbindelse svarede ${res.status}`);
    session ??= res.headers.get('mcp-session-id');
    if (notify) return null;
    const text = await res.text();
    const data = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).at(-1) ?? text;
    const msg = JSON.parse(data);
    if (msg.error) throw new Error(`eTilbudsavis' forbindelse: ${msg.error.message}`);
    return msg.result;
  };
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'privat-madplan', version: '1.0' } });
  await rpc('notifications/initialized', {}, true);
  return async (name, args) => {
    const r = await rpc('tools/call', { name, arguments: { near: near(), ...args } });
    if (r.isError) throw new Error(`eTilbudsavis' forbindelse: ${r.content?.[0]?.text ?? name}`);
    return r.structuredContent ?? JSON.parse(r.content.find((c) => c.type === 'text').text);
  };
}

/** Alle tilbud i en avis, 100 ad gangen. */
async function publicationOffers(call, publicationId) {
  const all = [];
  for (let offset = 0; offset < 3000; offset += 100) {
    const got = (await call('offers_search', { publicationIds: [publicationId], limit: 100, offset })).queries?.[0]?.offers ?? [];
    all.push(...got);
    if (got.length < 100) break;
  }
  return all;
}

/** Aviser med madvarer, der højst gælder lige så længe som et tilbud må (også indstik). Vin, legetøj, skønhed og nonfood springes over. */
export const foodIds = (publications) => publications
  .filter((p) => p.validFrom && p.validUntil && Date.parse(p.validUntil) - Date.parse(p.validFrom) <= MAX_DAYS * DAY)
  .filter((p) => !/non-?food|legetøj|skønhed|\bvin\b|flasker|spiritus|elektronik|tøj|have/i.test(p.label))
  .map((p) => p.id).sort();

/** MCP-forbindelsens tilbud har samme felter som søgesidernes, blot med andre navne til id. */
export const fromMcp = (o) => (o.source && o.source !== 'publication' ? null : toOffer({ ...o, publicId: o.id, publicationPublicId: o.publicationId, business: { ...o.business, countryCode: 'DK' } }));

/** Butikkens ugeaviser med datoer. Kataloger, indstik og nonfood-aviser er sorteret fra. */
export function leafletsOf(publications) {
  return publications
    .filter((p) => p.validFrom && p.validUntil && !/non-?food|indstik|katalog|\bvin\b|legetøj|hæfte|magasin/i.test(p.label))
    .map((p) => ({ from: localDate(p.validFrom, false), to: localDate(p.validUntil, true) }))
    .filter((p) => Date.parse(p.to) - Date.parse(p.from) <= 14 * DAY);
}

/** Id på alle aviser og på dem, der højst gælder i to uger. */
export function idsOf(publications) {
  const all = publications.filter((p) => p.validFrom && p.validUntil);
  return { all: all.map((p) => p.id).sort(), weekly: all.filter((p) => Date.parse(p.validUntil) - Date.parse(p.validFrom) <= 14 * DAY).map((p) => p.id) };
}

/** Hvornår slutter den nuværende avis, og hvornår starter den næste (hvis den er offentliggjort)? */
export function leafletStatus(leaflets, today) {
  const current = leaflets.filter((l) => l.from <= today && l.to >= today);
  const upcoming = leaflets.map((l) => l.from).filter((d) => d > today).sort();
  return {
    from: current.map((l) => l.from).sort().at(-1) ?? null,
    to: current.map((l) => l.to).sort().at(-1) ?? null,
    next: upcoming[0] ?? null,
  };
}

/**
 * Aviserne slås op hver 3. time og altid første gang efter kl. 9, hvor butikkerne typisk lægger nye aviser ud.
 * Et opslag er ét kald. Kun butikker med nye aviser hentes derefter.
 */
export function isDue(updatedAt, now = new Date()) {
  const latest = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9);
  if (latest > now) latest.setDate(latest.getDate() - 1);
  return new Date(updatedAt) < latest || now - new Date(updatedAt) >= 3 * 3600e3;
}

export function toOffer(o) {
  const storeId = STORES[o.business?.name?.toLowerCase()];
  // Uden price er det en "fra"-pris, en medlemspris eller et tilbud som "3 for 2". De vises, men bruges ikke i madplaner
  const price = [o.price, o.fromPrice, o.membershipPrice, o.appPrice].find((p) => p > 0) ?? null;
  if (!storeId || o.business.countryCode !== 'DK' || !o.validFrom || !o.validUntil) return null;
  const note = o.price > 0 ? null : o.fromPrice > 0 ? 'fra' : price ? 'kun medlemmer' : 'se avisen';
  const validFrom = localDate(o.validFrom, false);
  const validTo = localDate(o.validUntil, true);
  if (Date.parse(validTo) - Date.parse(validFrom) > MAX_DAYS * DAY) return null;
  const unit = { kilogram: 'g', liter: 'ml', litre: 'ml' }[o.baseUnit];
  const qty = unit && o.unitPrice > 0
    ? { amount: Math.round((o.price / o.unitPrice) * 1000), unit }
    : offerSize({ rawName: `${o.name} ${(o.description ?? '').replace(/ved køb af[^\n]*|max\.?[^\n]*(kunde|dag)[^\n]*/gi, '')}` });
  return { id: o.publicId, storeId, name: cleanName(o.name), size: sizeText(qty), qty, price, ...(note && { note }), ...(o.savings > 0 && { saved: o.savings }), validFrom, validTo };
}

/** Valgte butikker, hvis nuværende aviser ikke er gennemgået endnu. Intet hentes, før telefonen har fortalt sit valg. */
export function missingStores({ current = {}, scanned = {} }, selected) {
  return STORE_IDS.filter((id) => selected?.includes(id) && current[id]?.all.length && scanned[id] !== current[id].all.join());
}


/**
 * Hvor langt er hver valgt butik? state er 'klar', 'i gang', 'venter', 'fejl' eller 'ingen avis'.
 * active: { storeId, done, total, found } for den butik, der hentes lige nu (done af total aviser).
 */
export function storeProgress(data, selected, { active = null, lookup = false, failed = false } = {}) {
  const status = {};
  const missing = missingStores(data ?? {}, selected);
  let ahead = lookup ? 1 : 0;
  // Den igangværende butik står altid først i køen
  for (const id of [...missing].sort((a, b) => (b === active?.storeId) - (a === active?.storeId))) {
    if (active?.storeId === id) {
      ahead += 1;
      status[id] = { state: 'i gang', percent: Math.min(95, Math.round((active.done / Math.max(1, active.total)) * 100)), found: active.found, minutes: ahead };
    } else {
      ahead += 1;
      status[id] = failed ? { state: 'fejl' } : { state: 'venter', minutes: ahead };
    }
  }
  for (const id of selected ?? []) {
    if (status[id] || !STORE_IDS.includes(id)) continue;
    if (!data?.current?.[id]) status[id] = failed ? { state: 'fejl' } : { state: 'venter' };
    else status[id] = data.current[id].all.length ? { state: 'klar', at: data.scannedAt?.[id] ?? null } : { state: 'ingen avis' };
  }
  return status;
}

let active = null;
let lookup = false;

/**
 * Hele aviser gennem eTilbudsavis' forbindelse: ét opslag af aviserne og derefter hver valgt butiks madaviser.
 * Kalder save(data) undervejs, så nye tilbud kan ses, efterhånden som butikkerne bliver færdige.
 */
/** Samme vare til samme pris i to udgaver af butikkens avis vises kun én gang, helst den med pakkestørrelse. */
export function dedupe(offers, storeId) {
  const seen = new Map();
  for (const [key, o] of offers) {
    if (o.storeId !== storeId) continue;
    const same = [o.name.toLowerCase(), o.price, o.note ?? '', o.validFrom, o.validTo].join('|');
    const first = seen.get(same);
    if (!first) { seen.set(same, key); continue; }
    if (!offers.get(first).qty && o.qty) { offers.delete(first); seen.set(same, key); } else offers.delete(key);
  }
  return offers;
}

export async function downloadMcp(old, save, selected = selectedStores) {
  const call = await connectMcp();
  const today = localDate(new Date().toISOString(), false);
  let { leaflets, current: ids } = old ?? {};
  // Tilbud fra et andet sted eller fra appens gamle kilder bruges ikke
  const fromMcpBefore = old?.source === 'mcp' && old?.near === near();
  const offers = new Map((fromMcpBefore ? old.offers : []).filter((o) => o.validTo >= today).map((o) => [o.id, o]));
  let scanned = fromMcpBefore ? { ...old.scanned } : {};
  const scannedAt = fromMcpBefore ? { ...old.scannedAt } : {};
  if (!fromMcpBefore || !ids || isDue(old.updatedAt)) {
    lookup = true;
    const list = await call('publications_list', { limit: 100 });
    const pubs = {};
    for (const b of (list.categories ?? []).flatMap((c) => c.businesses ?? [])) {
      const storeId = STORES[b.name?.toLowerCase()];
      if (storeId) pubs[storeId] = [...(pubs[storeId] ?? []), ...(b.publications ?? [])];
    }
    leaflets = Object.fromEntries(STORE_IDS.map((id) => [id, leafletsOf(pubs[id] ?? [])]));
    ids = Object.fromEntries(STORE_IDS.map((id) => [id, { ...idsOf(pubs[id] ?? []), food: foodIds(pubs[id] ?? []) }]));
    lookup = false;
  }
  const waiting = () => missingStores({ current: ids, scanned }, selected());
  let done = 0;
  const state = () => ({ source: 'mcp', near: near(), updatedAt: new Date().toISOString(), offers: [...offers.values()], leaflets, current: ids, full: [], scanned, scannedAt, progress: { done, total: done + waiting().length } });
  await save(state());
  for (let storeId; (storeId = waiting()[0]);) {
    const pubs = ids[storeId].food ?? ids[storeId].weekly;
    active = { storeId, done: 0, total: pubs.length, found: 0 };
    // Gamle tilbud fra butikken ryger ud, så kun de nuværende aviser tæller
    for (const [key, o] of offers) if (o.storeId === storeId) offers.delete(key);
    let found = 0;
    for (const pub of pubs) {
      for (const raw of await publicationOffers(call, pub)) {
        const offer = fromMcp(raw);
        if (offer?.storeId === storeId) { offers.set(offer.id, offer); found++; }
      }
      active = { ...active, done: active.done + 1, found };
    }
    active = null;
    dedupe(offers, storeId);
    scannedAt[storeId] = new Date().toISOString();
    scanned = { ...scanned, [storeId]: ids[storeId].all.join() };
    done++;
    await save(state());
    console.log(`${storeId}: ${found} tilbud gennem eTilbudsavis' forbindelse`);
  }
  await save(state());
}

let cache = null;
let pending = null;
let failure = null;

/** Svarer straks med de gemte tilbud og opdaterer i baggrunden. */
export async function webOffers() {
  if (!cache) {
    const saved = await fs.readFile(cacheFile(), 'utf8').then(JSON.parse).catch(() => null);
    cache ??= saved;
  }
  const fresh = cache?.current && cache.source === 'mcp' && cache.near === near() && !isDue(cache.updatedAt) && !missingStores(cache, selectedStores()).length;
  if (!fresh && !pending && !(failure && Date.now() - failure.at < RETRY_AFTER)) {
    pending = downloadMcp(cache, async (data) => {
      cache = data;
      failure = null;
      await fs.writeFile(cacheFile(), JSON.stringify(data));
    }).then(() => console.log(`Hentede i alt ${cache.offers.length} tilbud fra eTilbudsavis`)).catch((err) => {
      console.error('eTilbudsavis:', err.message);
      failure = { at: Date.now() };
    }).finally(() => { pending = null; active = null; lookup = false; });
  }
  return {
    offers: cache?.offers ?? [],
    leaflets: cache?.leaflets ?? {},
    updatedAt: cache?.updatedAt ?? null,
    scanned: Object.keys(cache?.scanned ?? {}),
    progress: cache?.progress ?? null,
    status: storeProgress(cache, selectedStores(), { active, lookup, failed: Boolean(failure) && !pending }),
    loading: Boolean(pending),
    failed: Boolean(failure) && !fresh,
  };
}
