// Erstatter appens server, når Studiemad kører som statisk side på GitHub Pages.
// Tilbuddene og prishistorikken hentes fra data/tilbud.json, som GitHub opdaterer hver 3. time.
// Madplan, retter og indkøbsliste beregnes her på telefonen med den samme kode som på serveren.
import { catalog } from './lib/catalog.js';
import { CUISINES } from './lib/cuisines.js';
import { createFreePlan, listRecipes, matchOffers } from './lib/freeplan.js';
import { judge } from './lib/prices.js';
import { bargains } from './lib/bargains.js';

// Lokal dato som ÅÅÅÅ-MM-DD
const isoDate = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const datesFrom = (start, count) => {
  const [y, m, d] = start.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => isoDate(new Date(y, m - 1, d + i)));
};

let data = null;
let fetchedAt = 0;
let fromCache = false;

/** Henter tilbudsfilen. Den genbruges i 10 minutter, så skift mellem fanerne er hurtige. */
async function load() {
  if (data && Date.now() - fetchedAt < 10 * 60e3) return data;
  let res;
  try {
    res = await fetch('data/tilbud.json', { cache: 'no-cache' });
  } catch {
    if (data) return data;
    throw new Error('Ingen forbindelse. Prøv igen, når du har net.');
  }
  if (!res.ok) {
    if (data) return data;
    throw new Error('Tilbuddene kunne ikke hentes. Prøv igen om lidt.');
  }
  fromCache = res.headers.has('X-Gemt');
  data = await res.json();
  fetchedAt = Date.now();
  return data;
}

/** true, hvis det sidste svar kom fra telefonens eget lager, fordi der ikke var net. */
export const saved = () => fromCache;

const offersBetween = (all, storeIds, from, to) => all.filter((o) => storeIds.includes(o.storeId) && o.validFrom <= to && o.validTo >= from);
const recognised = (offers) => new Set([...matchOffers(offers).values()].flat().map((o) => o.offer.id));

function stores(d) {
  const today = isoDate(new Date());
  const current = d.offers.filter((o) => o.validTo >= today);
  let selected = null;
  try { selected = JSON.parse(localStorage.getItem('stores')); } catch { /* intet valg endnu */ }
  return {
    stores: d.stores.map((s) => ({ ...s, offerCount: current.filter((o) => o.storeId === s.id).length })),
    isExampleData: false,
    warning: d.warning ?? null,
    loading: false,
    sources: d.updatedAt ? [{ name: 'eTilbudsavis', updatedAt: d.updatedAt }] : [],
    cuisines: CUISINES,
    selected,
    aiAvailable: false,
    pushAvailable: false,
  };
}

function offers(d, query) {
  const storeIds = String(query.get('stores') ?? '').split(',');
  const today = isoDate(new Date());
  const list = offersBetween(d.offers, storeIds, today, datesFrom(today, 14).at(-1));
  const used = recognised(list);
  const deals = new Map(bargains(list).map((b) => [b.offer.id, b.percent]));
  const verdicts = judge(d.prices ?? { since: null, entries: {} }, list, catalog, today);
  return list.map((o) => ({ ...o, food: used.has(o.id), ...(deals.has(o.id) && { deal: deals.get(o.id) }), ...(verdicts.has(o.id) && { verdict: verdicts.get(o.id) }) }));
}

/** Samme tjek som serveren laver på formularen. */
function readRequest(d, body) {
  const fail = (message) => { throw new Error(message); };
  if (!Array.isArray(body.storeIds) || !body.storeIds.length) fail('Vælg mindst én butik.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body.startDate ?? '')) fail('Vælg en gyldig dato.');
  if (body.startDate < isoDate(new Date())) fail('Startdatoen kan ikke ligge i fortiden.');
  if (!Array.isArray(body.meals) || !body.meals.length) fail('Vælg mindst ét måltid.');
  const days = Math.min(7, Math.max(1, Math.round(Number(body.days) || 1)));
  const people = Math.min(12, Math.max(1, Math.round(Number(body.people) || 1)));
  const dates = datesFrom(body.startDate, days);
  const list = offersBetween(d.offers, body.storeIds, body.startDate, dates.at(-1));
  if (!list.length) fail('Der er endnu ingen tilbud for den periode i dine butikker. Vælg en tidligere dato eller flere butikker.');
  return {
    budget: null, avoid: '', wishes: '', diets: [], maxMinutes: null, recent: [], picks: [], fill: true, highProtein: false,
    cuisines: [], fewTrips: false, easy: false, have: [], likes: [], dislikes: [],
    ...body, people, dates, offers: list, useAi: false,
  };
}

/** Svarer på samme adresser som serveren: /api/stores, /api/offers, /api/recipes, /api/plan og /api/catalog. */
export async function handle(url, options = {}) {
  const { pathname, searchParams } = new URL(url, location.href);
  const body = options.body ? JSON.parse(options.body) : {};
  const route = pathname.slice(pathname.indexOf('/api/'));
  if (route === '/api/catalog') {
    return [...catalog.values()].filter((i) => !i.pantry).map(({ id, name, unit, pack }) => ({ id, name, unit, pack }))
      .sort((a, b) => a.name.localeCompare(b.name, 'da'));
  }
  if (route === '/api/selection') return {};
  if (route === '/api/push') throw new Error('Beskeder virker ikke i den udgave af Studiemad, der kører på GitHub.');
  const d = await load();
  if (route === '/api/stores') return stores(d);
  if (route === '/api/offers') return offers(d, searchParams);
  if (route === '/api/recipes') return listRecipes(readRequest(d, body));
  if (route === '/api/plan') return createFreePlan(readRequest(d, body));
  throw new Error('Noget gik galt. Prøv igen.');
}
