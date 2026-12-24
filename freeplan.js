import { catalog, parseSize } from './catalog.js';
import { recipes } from './recipes.js';
import { EASY } from './easy.js';
import { alternatives, buyWindow, canFreeze, canShare, frozenUses, keeps, planTrips } from './storage.js';
import { aisleOf } from './aisles.js';
import { PlanError } from './errors.js';

const MEAT = ['okse', 'svin', 'fjerkræ'];

// Faste valg i formularen -> mærker, der sorteres fra
export const DIETS = {
  vegetarisk: [...MEAT, 'fisk', 'skaldyr'],
  svin: ['svin'], gluten: ['gluten'], mælk: ['mælk'], nødder: ['nødder'], æg: ['æg'], fisk: ['fisk', 'skaldyr'],
};

const SYNONYMS = {
  kød: MEAT, svinekød: ['svin'], gris: ['svin'], grisekød: ['svin'], flæsk: ['svin'],
  oksekød: ['okse'], kylling: ['fjerkræ'], kalkun: ['fjerkræ'],
  laktose: ['mælk'], mælkeprodukter: ['mælk'], mejeriprodukter: ['mælk'], mejeri: ['mælk'],
  peanuts: ['nødder'], peanut: ['nødder'], jordnødder: ['nødder'], nød: ['nødder'],
  hvede: ['gluten'], vegetar: [...MEAT, 'fisk', 'skaldyr'], vegetarisk: [...MEAT, 'fisk', 'skaldyr'],
  vegansk: [...MEAT, 'fisk', 'skaldyr', 'mælk', 'æg'], fisk: ['fisk', 'skaldyr'],
};
const allTags = new Set([...catalog.values()].flatMap((i) => i.tags));

/** Oversætter fritekst til mærker og varer. Ukendte ord afvises, så intet fravalg ignoreres i stilhed. */
export function parseAvoid(text) {
  const tags = new Set();
  const ids = new Set();
  for (const raw of text.toLowerCase().split(/[,;.\n]|\s+(?:og|eller)\s+/)) {
    const term = raw.trim().replace(/^(ingen|uden|ikke)\s+/, '');
    if (!term) continue;
    const found = SYNONYMS[term] ?? (allTags.has(term) ? [term] : []);
    found.forEach((t) => tags.add(t));
    const forms = [term, term.replace(/(er|e|r)$/, '')].filter((f) => f.length >= 2);
    const hits = [...catalog.values()].filter((i) => [i.id, ...i.name.toLowerCase().split(/[ ,()]+/)]
      .some((w) => forms.some((f) => w.startsWith(f) || w.endsWith(f) || (f.length >= 5 && w.includes(f)))));
    hits.forEach((i) => ids.add(i.id));
    if (term.startsWith('svamp')) ids.add('champignon');
    else if (!found.length && !hits.length) {
      throw new PlanError(`Appen kender ikke "${term}" og kan derfor ikke sortere det fra. Ret ordet, eller fjern det.`, 400);
    }
  }
  return { tags, ids };
}

// Økologiske tilbud kendes på navnet, fx "Økologiske hakkede tomater" eller "Salling Øko"
export const isOrganic = (offer) => /øko|organic|\bbio\b/i.test(offer.name);

const packsFor = (amount, size) => Math.max(1, Math.ceil(amount / size - 0.02)); // 2 % under er i orden
const FREEZE_COST = 3; // en frisk vare vælges frem for en, der skal fryses, hvis prisen er næsten ens

/** Billigste måde at købe en vare på, så den er holdbar på alle datoer i uses. */
function buy(item, amount, uses, offersByItem, start, trips = 'fresh') {
  // Alt findes allerede i køkkenet
  if (amount <= 0) return { packs: 0, cost: 0, offer: null, size: 0, window: null };
  const normal = packsFor(amount, item.pack);
  let best = { packs: normal, cost: normal * item.price, offer: null, size: item.pack, window: buyWindow(item, uses, start, null, trips) };
  let bestScore = best.cost;
  for (const o of offersByItem.get(item.id) ?? []) {
    const window = buyWindow(item, uses, start, o.offer, trips);
    if (!window) continue;
    const n = packsFor(amount, o.amount);
    const score = n * o.offer.price + (window.freeze && trips === 'fresh' ? FREEZE_COST : 0);
    if (score <= bestScore) {
      best = { packs: n, cost: n * o.offer.price, offer: o.offer, size: o.amount, window };
      bestScore = score;
    }
  }
  return best;
}

// Forarbejdede varer og nonfood, der indeholder et varenavn uden at kunne erstatte varen
const NOT_RAW = /saft|juice|nektar|kage|suppe|pizza|sandwich|p[ao]stej|dressing|sauce|sovs|ketchup|(?<![a-zæøå])is(?![a-zæøå])|slik|vingummi|chokolade|foder|hunde|katte|nugget|panere|færdigret|shampoo|sæbe|creme|frø\b|plante|smoothie|babymad|røget|gravad|marinere|med smag|krydderi|drikke?\b|syltede|stegte|ristede|salat|mos\b|gratin|lasagne|frikadelle|bøf|tærte|spirer|duft|\bmix\b|ramen|instant|franske|fyldt|på glas/i;
// Ord, der afslører, at hele tilbuddet er noget andet end råvarer
const NOT_FOOD_ITEM = /sodavand|yoggi|surdej|røget hamburgerryg|\bmenu\b|chips|snack|pålæg|\bpakker\b|blomkålsris|(?<![a-zæøå])dl(?![a-zæøå])|survare|spegepølse|kaffe|espresso|(tortillas?|butterdej|schnitzel).* med |knorr|dolmio|hvidkål,? hakket|hakket (hvid|grøn|rød)kål/i;

function itemsFor(name) {
  const items = new Set();
  if (NOT_FOOD_ITEM.test(name)) return items;
  // "Gulerødder, løg eller porrer" og "Creme fraiche el. madlavningsfløde" er tilbud på hver af varerne
  for (const part of name.split(/\s+(?:eller|el\.?)\s+|,/i)) {
    // Kun ordene før "med", "i", "til" og "af" navngiver varen: "Sardiner i olivenolie" er ikke oliven
    const head = part.split(/\s(?:med|i|til|fra|af)\s/i)[0];
    const hit = [...catalog.values()].find((i) => {
      const m = i.match?.exec(part);
      return m && m.index < head.length && !NOT_RAW.test(head.slice(0, m.index) + ' ' + head.slice(m.index + m[0].length));
    });
    if (hit) items.add(hit);
  }
  return items;
}

export function matchOffers(offers) {
  const byItem = new Map();
  for (const offer of offers) {
    if (!(offer.price > 0) || offer.note) continue; // "fra"- og medlemspriser kan man ikke regne med
    const size = offer.qty ?? parseSize(offer.size);
    for (const item of itemsFor(offer.name)) {
      // Cremefraiche og fløde sælges også efter vægt, og 1 g svarer til ca. 1 ml
      let amount = size?.unit === item.unit || (size?.unit === 'g' && item.unit === 'ml') ? size.amount : null;
      // Et kålhoved eller bundt sælges enkeltvis, også når der kun står vægt eller slet ingen størrelse
      if (!amount && item.pack === 1) amount = 1;
      if (!(amount > 0)) continue;
      byItem.set(item.id, [...(byItem.get(item.id) ?? []), { offer, amount }]);
    }
  }
  return byItem;
}

const mainType = (r) => ['okse', 'svin', 'fjerkræ', 'fisk', 'skaldyr'].find((t) => r.tags.has(t)) ?? 'grønt';

function formatAmount(item, amount) {
  if (item.unit === 'g' || item.unit === 'ml') {
    const n = amount < 50 ? Math.max(5, Math.round(amount / 5) * 5) : Math.round(amount / 10) * 10;
    const pieces = item.piece ? ` (ca. ${Math.max(1, Math.round(amount / item.piece))} stk.)` : '';
    return `${n} ${item.unit} ${item.name}${pieces}`;
  }
  const n = Math.max(item.unit === 'fed' ? 1 : 0.25, Math.round(amount * 4) / 4);
  const text = item.unit === 'fed' ? String(Math.round(n)) : n.toLocaleString('da-DK');
  return `${text} ${item.unit === 'stk' ? 'stk.' : item.unit} ${item.name}`;
}

/** Basisvare med mængde, fx "1,5 spsk. olie" eller "2 bouillonterninger" */
function formatPantry(item, amount, unit) {
  if (amount == null) return item.name;
  const half = Math.max(0.5, Math.round(amount * 2) / 2);
  const n = (x) => x.toLocaleString('da-DK');
  if (unit === 'g') return `${Math.max(10, Math.round(amount / 10) * 10)} g ${item.name}`;
  if (unit === 'terning') return `${n(half)} ${half > 1 ? 'bouillonterninger' : 'bouillonterning'}`;
  if (unit === 'blade') {
    const count = Math.max(1, Math.round(amount));
    return count === 1 ? '1 laurbærblad' : `${count} laurbærblade`;
  }
  return `${n(half)} ${unit} ${item.name}`;
}

/** Opskrifterne er skrevet til 4 personer; her omregnes også mængderne i selve teksten. */
export function scaleStep(step, scale) {
  const round = (n, to) => (Math.max(to, Math.round(n / to) * to)).toLocaleString('da-DK', { maximumFractionDigits: 2 });
  return step
    .replace(/(\d+(?:,\d+)?)(?:-(\d+))? (dl|liter|spsk\.|tsk\.|g)(?=[\s,.;)]|$)/g, (_, a, b, unit) => {
      const to = { dl: 0.5, liter: 0.1, 'spsk.': 0.5, 'tsk.': 0.5, g: 10 }[unit];
      const one = (x) => round(Number(x.replace(',', '.')) * scale, to);
      return `${one(a)}${b ? `-${one(b)}` : ''} ${unit}`;
    })
    .replace(/(Form|til) 4 (bøffer|karbonader|krebinetter|stykker)/g, (_, verb, word) => {
      const n = Math.max(1, Math.round(4 * scale));
      const single = { bøffer: 'bøf', karbonader: 'karbonade', krebinetter: 'krebinet', stykker: 'stykke' };
      return `${verb} ${n} ${n === 1 ? single[word] : word}`;
    });
}

/**
 * Lægger blokke på datoerne. En blok er en ret til len dage i træk; recipe: null betyder, at appen vælger.
 * Med fill: false springes de tomme blokke over.
 */
function attempt({ order, dates, meals, pool, scale, offersByItem, recent, likes, stock, thrift, fill, trips, random }) {
  // Hver ret får ét tilfældigt humør pr. plan, så nye planer giver nye forslag. Favoritter kommer oftere
  const mood = new Map(Object.values(pool).flat().map((r) => [r, (60 * random()) / thrift - (recent.has(r.title) ? 60 : 0) + (likes.has(r.title) ? 35 : 0)]));
  const picked = new Set(Object.values(order).flat().map((b) => b.recipe).filter(Boolean));
  const starts = meals.flatMap((type, m) => {
    let at = 0;
    return order[type].map((block) => {
      const start = { ...block, type, at, m };
      at += block.len;
      return start;
    });
  }).sort((a, b) => a.at - b.at || a.m - b.m);

  const needs = new Map(); // nøgle -> { item, amount, uses, bought }
  const latest = new Map(); // vare-id -> nøgle på det seneste indkøb. Holder varen ikke, købes den igen
  const first = new Map(); // vare-id -> nøgle på første indkøb. Det, man har i køkkenet, bruges dér
  const chosen = [];
  let total = 0;
  for (const { type, at, len, recipe: fixed } of starts) {
    if (!fixed && !fill) continue;
    const used = chosen.filter((c) => c.type === type);
    const unused = pool[type].filter((r) => !picked.has(r) && !used.some((c) => c.recipe === r));
    let best = null;
    for (const recipe of fixed ? [fixed] : unused.length ? unused : pool[type]) {
      let cost = 0;
      let value = 0;
      let onOffer = 0;
      let stale = 0; // varer, der ikke holder, til de skal bruges, når man kun handler én gang
      const changes = [];
      for (const { item, amount } of recipe.items) {
        if (item.pantry) continue;
        const date = dates[at];
        const last = needs.get(latest.get(item.id));
        const old = last && canShare(item, last.uses[0], date, trips) ? last : null;
        const key = old ? latest.get(item.id) : `${item.id}:${date}`;
        const need = (old?.amount ?? 0) + amount * scale * len;
        const uses = old ? [...new Set([...old.uses, date])] : [date];
        const have = (first.get(item.id) ?? key) === key ? stock.get(item.id) ?? 0 : 0;
        const bought = buy(item, need - have, uses, offersByItem, dates[0], trips);
        if (bought.window?.stale && !old?.bought.window?.stale) stale += 1;
        cost += bought.cost - (old?.bought.cost ?? 0);
        const worth = (amount / item.pack) * item.price;
        value += worth;
        if (bought.offer || !bought.packs) onOffer += worth;
        changes.push({ key, item, amount: need, uses, bought, fromStock: Math.min(have, need) });
      }
      const same = used.filter((c) => mainType(c.recipe) === mainType(recipe)).length;
      const repeat = used.at(-1) && mainType(used.at(-1).recipe) === mainType(recipe) ? 1 : 0;
      const kin = chosen.filter((c) => c.recipe.family === recipe.family).length;
      const score = 35 * (onOffer / value) - (0.35 * thrift * cost) / Math.max(scale, 0.5) / len - 12 * same - 10 * repeat - 30 * kin - 40 * stale + (mood.get(recipe) ?? 0);
      if (!best || score > best.score) best = { score, recipe, changes, cost };
    }
    for (const c of best.changes) {
      needs.set(c.key, c);
      latest.set(c.item.id, c.key);
      if (!first.has(c.item.id)) first.set(c.item.id, c.key);
    }
    total += best.cost;
    chosen.push({ at, len, type, recipe: best.recipe });
  }
  return { chosen, needs, total };
}

// Fra så mange gram protein pr. person kalder vi en ret proteinrig
export const HIGH_PROTEIN = { aftensmad: 30, frokost: 20, morgenmad: 20 };
const isHighProtein = (r) => r.protein >= HIGH_PROTEIN[r.type];

/** Må varen bruges med de valgte fravalg? */
function itemFilter({ avoid, diets }) {
  const { tags, ids } = parseAvoid(avoid);
  diets.flatMap((d) => DIETS[d]).forEach((t) => tags.add(t));
  return (item) => !ids.has(item.id) && !item.tags.some((t) => tags.has(t));
}

function recipeFilter({ avoid, diets, maxMinutes }) {
  const { tags, ids } = parseAvoid(avoid);
  diets.flatMap((d) => DIETS[d]).forEach((t) => tags.add(t));
  return (r) => (!maxMinutes || r.minutes <= maxMinutes)
    && ![...r.tags].some((t) => tags.has(t)) && !r.items.some((i) => ids.has(i.item.id));
}

// Morgenmad har intet køkken og passer derfor til alle
const inCuisines = (r, cuisines) => !cuisines.length || !r.cuisines.length || r.cuisines.some((c) => cuisines.includes(c));

// Salt og peber står kun på listen, når trinene bruger dem
const seasoning = (recipe) => {
  const text = recipe.steps.join(' ');
  return /peber/.test(text) ? ['salt og peber'] : /salt/.test(text) ? ['salt'] : [];
};

// Hvor mange dage en færdiglavet ret holder i køleskabet, og om den kan fryses.
// Retter, der skal laves friske, laves hver dag. De andre laves så få gange som muligt
const FRESH_ONLY = /sandwich|toast|røræg|spejlæg|omelet|pandekager|panini|croque|club|rejemad|wrap|bagt kartoffel|fish and chips|schnitzel|cordon bleu|burger|calzone|quesadilla|skyr|yoghurt|^havregrød med|hytteost med/i;
const FREEZES = /suppe|karry|curry|gryde|chili|dahl|lasagne|bolognese|kødsauce|frikadelle|boller|stroganoff|gullasch|labskovs|masala|korma|tikka|mujadara|tærte|shepherd|moussaka|pastitsio|enchiladas|millionbøf|keema|ragu|minestrone|ratatouille|farsbrød|forloren|pasta e fagioli/i;
export function keepsCooked(recipe) {
  if (FRESH_ONLY.test(recipe.title) || recipe.items.some((i) => i.item.id === 'avocado')) return { days: 1, freeze: false };
  const seafood = recipe.tags.has('fisk') || recipe.tags.has('skaldyr');
  return { days: seafood ? 2 : 3, freeze: EASY.has(recipe.title) || (FREEZES.test(recipe.title) && !recipe.tags.has('skaldyr')) };
}
/** Deler en valgt ret over flere dage i så få madlavninger som muligt, fx 4 dage med wok -> 2 + 2. */
export function cookings(recipe, days) {
  const keep = keepsCooked(recipe);
  const times = keep.freeze ? 1 : Math.ceil(days / keep.days);
  return Array.from({ length: times }, (_, i) => Math.floor(days / times) + (i < days % times ? 1 : 0));
}

const describe = (recipe, scale) => ({
  type: recipe.type,
  title: recipe.title,
  minutes: recipe.minutes,
  protein: recipe.protein,
  kcal: recipe.kcal,
  cuisines: recipe.cuisines,
  itemIds: recipe.items.filter((i) => !i.item.pantry).map((i) => i.item.id),
  steps: recipe.steps.map((s) => scaleStep(s, scale)),
  ingredients: [...recipe.items.map(({ item, amount, unit }) => (item.pantry ? formatPantry(item, amount == null ? null : amount * scale, unit) : formatAmount(item, amount * scale))), ...seasoning(recipe)],
});

/** Alle retter, der passer til fravalgene, med dem der udnytter tilbuddene bedst først. */
export function listRecipes({ dates, meals, people, avoid, diets, maxMinutes, easy = false, have = [], offers, organic = false }) {
  if (organic) offers = offers.filter(isOrganic);
  const stock = stockMap(have);
  // De meget lette laves den første dag, så prisen er for alle dagene på én gang
  const batch = easy ? dates.length : 1;
  if (easy) [dates, meals] = [[dates[0]], ['aftensmad']];
  const ok = recipeFilter({ avoid, diets, maxMinutes });
  const offersByItem = matchOffers(offers);
  const scale = (people / 4) * batch;
  return recipes.filter((r) => meals.includes(r.type) && (!easy || EASY.has(r.title)) && ok(r)).map((recipe) => {
    const items = recipe.items.filter((i) => !i.item.pantry);
    const value = items.reduce((s, i) => s + (i.amount / i.item.pack) * i.item.price, 0);
    let best = null;
    for (const date of dates) {
      const bought = items.map((i) => ({ ...i, ...buy(i.item, i.amount * scale - (stock.get(i.item.id) ?? 0), [date], offersByItem, dates[0]) }));
      const price = bought.reduce((s, b) => s + b.cost, 0);
      if (!best || price < best.price) best = { price, bought };
    }
    const onOffer = best.bought.filter((b) => b.offer);
    const fromKitchen = best.bought.filter((b) => !b.packs).map((b) => b.item.name);
    return {
      ...describe(recipe, scale),
      highProtein: isHighProtein(recipe),
      keeps: keepsCooked(recipe),
      price: best.price,
      itemCount: items.length,
      offers: onOffer.map((b) => ({ name: b.offer.name, storeId: b.offer.storeId })),
      fromKitchen,
      offerShare: onOffer.reduce((s, b) => s + (b.amount / b.item.pack) * b.item.price, 0) / value,
    };
  }).sort((a, b) => b.offerShare - a.offerShare);
}

const freshFor = (recipe) => EASY.get(recipe.title).map((id) => catalog.get(id).name);

/** Det, man har i køkkenet: [{ id, amount }] -> vare-id -> mængde */
const stockMap = (have) => {
  const map = new Map();
  for (const { id, amount } of have) if (catalog.has(id) && !catalog.get(id).pantry && amount > 0) map.set(id, (map.get(id) ?? 0) + amount);
  return map;
};

/** Retter uden for planen, der kan bruge en rest. Bedst er en ret, der bruger det meste uden at mangle meget. */
function ideasFor(item, left, { scale, ok, used }) {
  return recipes.filter((r) => ok(r) && !used.has(r.title)).flatMap((r) => {
    const need = r.items.find((i) => i.item === item)?.amount * scale;
    return need ? [{ title: r.title, fit: Math.min(need, left) / Math.max(need, left) }] : [];
  }).sort((a, b) => b.fit - a.fit).slice(0, 2).map((r) => r.title);
}

function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createFreePlan({
  dates, meals, people, budget, avoid, diets, maxMinutes, recent = [], picks = [], fill = true, highProtein = false, cuisines = [], fewTrips = false, trips: chosenTrips, easy = false,
  have = [], likes = [], dislikes = [], offers, organic = false, random = Math.random,
}) {
  // Økologisk: kun økologiske tilbud bruges. Varer uden tilbud skal købes økologisk til normalpris
  if (organic) offers = offers.filter(isOrganic);
  const stock = stockMap(have);
  const disliked = new Set(dislikes);
  // Meget let: én ret laves den første dag, og resten fryses i portioner
  if (easy) {
    if (picks.some((p) => !EASY.has(p.title))) throw new PlanError('Retten er ikke en af de meget lette. Vælg en anden.', 400);
    [meals, picks, fill] = [['aftensmad'], picks.slice(0, 1).map((p) => ({ ...p, days: dates.length })), true];
  }
  const ok = recipeFilter({ avoid, diets, maxMinutes });
  // Protein og køkken gælder de retter, appen vælger. Egne valg afvises ikke
  const pool = Object.fromEntries(meals.map((type) => [type, recipes.filter((r) => r.type === type && ok(r)
    && !disliked.has(r.title) && (!easy || EASY.has(r.title)) && (!highProtein || isHighProtein(r)) && inCuisines(r, cuisines))]));
  if (!picks.length) fill = true;

  const blocks = Object.fromEntries(meals.map((type) => [type, []]));
  for (const { title, days } of picks) {
    const recipe = recipes.find((r) => r.title === title);
    if (!recipe) throw new PlanError(`Retten "${title}" findes ikke længere. Fjern den fra dine valg.`, 400);
    if (!blocks[recipe.type]) throw new PlanError(`"${title}" er ${recipe.type}, som ikke er valgt under Måltider.`, 400);
    if (!ok(recipe)) throw new PlanError(`"${title}" passer ikke til dine fravalg eller din tidsgrænse. Fjern retten, eller ret valgene.`, 400);
    for (const len of easy ? [days] : cookings(recipe, days)) blocks[recipe.type].push({ recipe, len });
  }
  for (const type of meals) {
    const left = dates.length - blocks[type].reduce((s, b) => s + b.len, 0);
    if (left < 0) throw new PlanError(`Du har valgt ${type} til ${dates.length - left} dage, men planen er på ${dates.length}. Vælg flere dage eller færre retter.`, 400);
    if (left && fill && !pool[type].length) {
      throw new PlanError(`Ingen retter til ${type} passer til alle dine valg. Vælg flere køkkener, fjern et fravalg, eller vælg længere tid.`, 422);
    }
    if (easy && left) blocks[type].push({ recipe: null, len: left });
    else for (let i = 0; i < left; i++) blocks[type].push({ recipe: null, len: 1 });
  }

  const shared = { dates, meals, pool, scale: people / 4, offersByItem: matchOffers(offers), recent: new Set(recent), likes: new Set(likes), stock, trips: chosenTrips ?? (fewTrips ? 'few' : 'fresh'), random };
  // Læg først de valgte retter i den rækkefølge, hvor tilbuddenes datoer udnyttes bedst
  let order = blocks;
  if (picks.length) {
    let cheapest = attempt({ ...shared, order, thrift: 1, fill: false }).total;
    for (let i = 0; i < 40; i++) {
      const other = Object.fromEntries(meals.map((type) => [type, shuffled(blocks[type], random)]));
      const { total } = attempt({ ...shared, order: other, thrift: 1, fill: false });
      if (total < cheapest) { cheapest = total; order = other; }
    }
  }
  let best = null;
  // Med budget prøves igen med stigende sparsommelighed, til planen kan holdes
  for (let i = 0; i < 25; i++) {
    const plan = attempt({ ...shared, order, thrift: 1 + i / 4, fill });
    const over = budget ? Math.max(0, plan.total - budget) : 0;
    if (!best || over < best.over) best = { ...plan, over };
    if (!over) break;
  }

  const sizeOf = (packs, item, offer) => (offer
    ? (packs === 1 ? offer.size || '1 stk.' : `${packs} × ${offer.size || '1 stk.'}`)
    : `${packs} × ${item.pack} ${item.unit === 'stk' ? 'stk.' : item.unit}`);
  const allowed = itemFilter({ avoid, diets });
  const all = [...best.needs.values()];
  const entries = all.filter((n) => n.bought.packs > 0).map((n) => ({ ...n, window: n.bought.window, storeId: n.bought.offer?.storeId ?? null }));
  const kitchen = all.filter((n) => n.fromStock > 0).map((n) => ({ itemId: n.item.id, name: n.item.name, unit: n.item.unit, amount: n.fromStock, text: formatAmount(n.item, n.fromStock) }));
  const buyDays = planTrips(entries);
  const thaw = new Map(); // dato -> varer, der skal tages op af fryseren til den dag
  const shopping = entries.map((e) => {
    const { item, amount, uses, bought: { packs, cost, offer, size } } = e;
    // Sparet i forhold til normalprisen: butikkens eget tal, ellers et skøn ud fra appens normalpris
    const saved = offer ? (offer.saved ? packs * offer.saved : Math.max(0, (packs * size * item.price) / item.pack - cost)) : 0;
    const buyOn = buyDays.get(e);
    const freezeFor = frozenUses(item, uses, buyOn, e.window.freeze);
    for (const date of freezeFor) thaw.set(date, [...(thaw.get(date) ?? []), item]);
    return {
      itemId: item.id,
      itemName: item.name,
      name: offer ? offer.name : item.name[0].toUpperCase() + item.name.slice(1),
      amount: sizeOf(packs, item, offer),
      storeId: offer?.storeId ?? null,
      validFrom: offer?.validFrom ?? null,
      validTo: offer?.validTo ?? null,
      price: Math.round(cost * 100) / 100,
      buyOn, uses, freezeFor, ...(e.window.stale && { stale: true }), ...(organic && !offer && { organic: true }),
      saved: Math.round(saved), aisle: aisleOf(item.id),
      alternatives: alternatives({ item, amount, uses, offer, day: buyOn, offersByItem: shared.offersByItem, allowed, packsFor, sizeOf }),
    };
  }).sort((a, b) => a.buyOn.localeCompare(b.buyOn));
  // Det, der er til overs, når pakkerne er brugt, og forslag til retter, der kan bruge det
  const fits = recipeFilter({ avoid, diets, maxMinutes: null });
  const used = new Set(best.chosen.map((c) => c.recipe.title));
  const leftovers = entries.flatMap(({ item, amount, fromStock, bought: { packs, size } }) => {
    const left = packs * size - (amount - fromStock);
    if (left < size * 0.15 || left * (item.unit === 'g' || item.unit === 'ml' ? 1 : 100) < 15) return [];
    return [{
      itemId: item.id, name: item.name, unit: item.unit, amount: left, text: formatAmount(item, left), keeps: keeps(item), freeze: canFreeze(item),
      ideas: ideasFor(item, left, { scale: shared.scale, ok: (r) => fits(r) && !disliked.has(r.title), used }),
    }];
  });
  return {
    budget, shopping, easy, kitchen, leftovers,
    total: Math.round(shopping.reduce((s, i) => s + i.price, 0)),
    pantry: ['salt', 'peber', ...new Set(best.chosen.flatMap((c) => c.recipe.items.filter((i) => i.item.pantry).map((i) => i.item.name)))],
    days: dates.map((date, d) => ({
      date,
      meals: meals.flatMap((type) => {
        const c = best.chosen.find((x) => x.type === type && x.at <= d && d < x.at + x.len);
        if (!c) return [];
        const nth = d - c.at;
        const keep = keepsCooked(c.recipe).days;
        if (nth) return [{ type, title: c.recipe.title, leftover: true, kcal: c.recipe.kcal, frozen: nth >= (easy ? 2 : keep), fresh: easy ? freshFor(c.recipe) : [] }];
        const frozen = (thaw.get(date) ?? []).filter((item) => c.recipe.items.some((i) => i.item === item)).map((item) => item.name);
        return [{ ...describe(c.recipe, shared.scale * c.len), portionDays: c.len, keepsDays: keep, thaw: frozen, ...(easy && { portions: people * c.len, freeze: people * Math.max(0, c.len - 2), fresh: freshFor(c.recipe) }) }];
      }),
    })),
  };
}
