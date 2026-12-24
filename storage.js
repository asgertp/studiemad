// Holdbarhed, indkøbsdage og alternativer til varer, der er udsolgt.
import { catalog } from './catalog.js';
import { aisleOf } from './aisles.js';

// Forsigtige skøn: hele dage fra køb til brug, uåbnet og opbevaret rigtigt. Datomærkningen på varen gælder altid.
// Varer, der ikke står her, er kolonial eller frost og holder længere end en madplan.
const KEEPS = Object.fromEntries(`
hakketokse 1, hakketsvin 1, kalvflæsk 1, hakketkylling 1, kyllingebryst 2, kyllingelår 2, helkylling 2, kalkun 2, mørbrad 3, koteletter 3,
flanksteak 3, oksetern 3, medister 3, flæsk 3, bacon 10, skinke 7, pølser 7, chorizo 20, laks 1, torsk 1, rejer 2, æg 21, smør 30, mælk 6, fløde 10,
cremefraiche 14, feta 30, mozzarella 14, hårdost 30, skyr 14, hytteost 10, skiveost 14, halloumi 30, yoghurt 14, flødeost 14, gulerødder 14, løg 30,
hvidløg 30, kartofler 21, sødkartofler 14, broccoli 5, blomkål 6, porrer 7, champignon 4, peberfrugt 7, squash 6, spinat 3, spidskål 7, hvidkål 14,
cherrytomater 6, tomater 6, agurk 6, salat 4, rødbeder 21, aubergine 5, citron 14, lime 14, ingefær 14, persille 4, forårsløg 5, selleri 21, pastinak 14,
græskar 21, avocado 4, æbler 21, bananer 5, gnocchi 14, brød 4, rugbrød 7, burgerboller 5, pitabrød 7, pizzadej 7, tofu 14, hummus 7
`.split(',').map((x) => { const [id, days] = x.trim().split(' '); return [id, Number(days)]; }));

const FREEZABLE = new Set(`hakketokse hakketsvin kalvflæsk hakketkylling kyllingebryst kyllingelår helkylling kalkun mørbrad koteletter flanksteak
oksetern medister flæsk bacon pølser laks torsk rejer brød rugbrød burgerboller pitabrød`.split(/\s+/));

export const keeps = (item) => KEEPS[item.id] ?? 365;
export const canFreeze = (item) => FREEZABLE.has(item.id);
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const max = (...dates) => dates.filter(Boolean).sort().at(-1);
const min = (...dates) => dates.filter(Boolean).sort()[0];

/** Kan en senere brug dække af samme indkøb, eller skal varen købes frisk igen? */
export const canShare = (item, firstUse, date, trips = 'fresh') => trips === 'one' || canFreeze(item) || daysBetween(firstUse, date) <= keeps(item);

/**
 * Hvornår kan varen købes, så den er frisk, når den bruges? uses er datoer i rækkefølge.
 * freeze betyder, at den skal fryses, fordi tilbuddet slutter for tidligt, eller fordi man vil handle færre gange.
 */
export function buyWindow(item, uses, start, offer = null, trips = 'fresh') {
  if (trips === 'one') {
    // Alt købes på første dag. Tilbuddet skal gælde den dag
    if (offer && ((offer.validFrom && offer.validFrom > start) || (offer.validTo && offer.validTo < start))) return null;
    const tooLong = daysBetween(start, uses.at(-1)) > keeps(item);
    return { from: start, to: start, freeze: tooLong && canFreeze(item), ...(tooLong && !canFreeze(item) && { stale: true }) };
  }
  const fewTrips = trips === true || trips === 'few';
  const to = min(uses[0], offer?.validTo);
  const earliest = max(start, offer?.validFrom);
  const from = max(earliest, addDays(uses.at(-1), -keeps(item)));
  if (from <= to && !(fewTrips && canFreeze(item) && from > earliest)) return { from, to, freeze: false };
  return canFreeze(item) && earliest <= to ? { from: earliest, to, freeze: true } : null;
}

/** Færrest mulige indkøbsdage, der rammer alle vinduer, så sent som muligt. Giver købsdagen for hver vare. */
export function planTrips(entries) {
  const trips = [];
  for (const { window } of [...entries].sort((a, b) => a.window.to.localeCompare(b.window.to))) {
    if (!trips.some((d) => d >= window.from && d <= window.to)) trips.push(window.to);
  }
  const visits = new Set(); // butik på dag
  const days = new Map();
  const fits = (e) => trips.filter((d) => d >= e.window.from && d <= e.window.to);
  // Varer med færrest muligheder først. Resten lægges på en dag, hvor man alligevel er i butikken
  for (const e of [...entries].sort((a, b) => fits(a).length - fits(b).length)) {
    const options = fits(e);
    const day = options.find((d) => visits.has(`${e.storeId}:${d}`)) ?? (keeps(e.item) <= 7 && !e.window.freeze ? options.at(-1) : options[0]);
    visits.add(`${e.storeId}:${day}`);
    days.set(e, day);
  }
  return days;
}

/** Datoer, hvor varen skal bruges fra fryseren. */
export const frozenUses = (item, uses, day, freeze) => (freeze || canFreeze(item) ? uses.filter((d) => daysBetween(day, d) > keeps(item)) : []);

// vare: alternativer, bedste først. Tallet er mængden i alternativets enhed pr. enhed af den oprindelige vare
const SWAPS = Object.fromEntries(`
hakketokse: kalvflæsk, hakketsvin, hakketkylling, linser 0.5
hakketsvin: kalvflæsk, hakketokse, hakketkylling
kalvflæsk: hakketsvin, hakketokse, hakketkylling
hakketkylling: kalvflæsk, hakketsvin, hakketokse
kyllingebryst: kalkun, mørbrad, kyllingelår 1.6, tofu
kyllingelår: kyllingebryst 0.6, kalkun 0.6
helkylling: kyllingelår, kyllingebryst 0.55
kalkun: kyllingebryst, mørbrad
mørbrad: koteletter 1.1, kalkun, kyllingebryst
koteletter: mørbrad 0.85, kyllingebryst 0.85
flanksteak: mørbrad, kyllingebryst
oksetern: mørbrad, hakketokse
medister: pølser, hakketsvin
flæsk: koteletter, bacon 0.7
bacon: skinke, chorizo
skinke: bacon
pølser: medister, chorizo 0.7
chorizo: pølser, bacon
laks: torsk, rejer 0.7
torsk: laks, rejer 0.7
rejer: laks, torsk, kyllingebryst
tun: makrel, laks
makrel: tun
fløde: cremefraiche, kokosmælk
cremefraiche: skyr, yoghurt, fløde
feta: halloumi, hytteost
mozzarella: skiveost, hårdost 0.5
hårdost: mozzarella 1.2, skiveost
skyr: yoghurt, hytteost
hytteost: skyr, flødeost
skiveost: mozzarella
halloumi: feta, tofu
yoghurt: skyr
flødeost: cremefraiche, hytteost
gulerødder: pastinak, selleri, rødbeder
løg: porrer, forårsløg 0.01
kartofler: sødkartofler, selleri
sødkartofler: kartofler, gulerødder
broccoli: bønner, blomkål 0.002, spidskål 0.0015
blomkål: broccoli 600, spidskål
porrer: løg, spidskål 0.0015
champignon: squash 0.004, aubergine 0.004
peberfrugt: squash 0.7, gulerødder 120
squash: aubergine 0.9, peberfrugt 1.5
spinat: spidskål 0.0015, broccoli
spidskål: hvidkål 0.8, broccoli 600, porrer 500
hvidkål: spidskål 1.2
cherrytomater: tomater
tomater: cherrytomater, flåede
agurk: peberfrugt 2, salat
salat: spinat 150, spidskål 0.5
rødbeder: gulerødder
ærter: bønner, majs
bønner: ærter, broccoli
majs: ærter
wokgrønt: broccoli, spidskål 0.0015
aubergine: squash 1.2, champignon 250
citron: lime 1.5
lime: citron 0.6
persille: forårsløg
forårsløg: løg 60, porrer 100
selleri: pastinak, gulerødder
pastinak: gulerødder, selleri
græskar: sødkartofler 900, gulerødder 900
avocado: hummus 100
bananer: æbler
bær: æbler 0.008, bananer 0.008
pasta: spaghetti, gnocchi 1.6
spaghetti: pasta
lasagneplader: pasta
ris: bulgur, couscous
bulgur: couscous, ris
couscous: bulgur, ris
nudler: spaghetti, ris
gnocchi: pasta 0.6, kartofler
flåede: tomater
kokosmælk: fløde 0.8
linser: kikærter 2, hvidebønner 2
kikærter: hvidebønner, kidneybønner
kidneybønner: sortebønner, hvidebønner, kikærter
sortebønner: kidneybønner, kikærter
hvidebønner: kikærter, kidneybønner
tortillas: pitabrød 0.75
rugbrød: brød
brød: rugbrød
burgerboller: pitabrød, brød 80
pitabrød: burgerboller, tortillas 1.3
pizzadej: pitabrød 0.012
tofu: halloumi, kikærter 1.3
`.trim().split('\n').map((line) => {
  const [id, list] = line.split(': ');
  return [id, list.split(', ').map((x) => { const [alt, factor] = x.split(' '); return { item: catalog.get(alt), factor: Number(factor ?? 1) }; })];
}));
export const swapTable = SWAPS;

function tipFor(from, to) {
  if (/^hakket/.test(to.id) || to.tags.includes('fjerkræ')) return 'Steg kødet helt igennem.';
  if (to.tags.includes('fisk') || to.id === 'rejer') return 'Skal kun have få minutter. Kom det i til sidst.';
  if (to.id === 'mørbrad' && ['oksetern', 'flanksteak'].includes(from.id)) return 'Skal have kortere tid end oksekød. Steg det igennem.';
  if (from.tags.includes('fjerkræ') || from.tags.includes('svin')) return to.id === 'tofu' ? 'Pres væden ud, og steg tofuen sprød.' : 'Tilpas stegetiden, til kødet er gennemstegt.';
  if (to.id === 'linser') return 'Kog linserne med i 15-20 min. med lidt ekstra væske.';
  if (['skyr', 'yoghurt'].includes(to.id)) return 'Rør det i til sidst, og lad det ikke koge.';
  if (['pastinak', 'selleri', 'rødbeder', 'sødkartofler', 'kartofler', 'gulerødder'].includes(to.id)) return 'Kogetiden kan være anderledes. Smag, om det er mørt.';
  return null;
}

/**
 * Alternativer, hvis tilbudsvaren er udsolgt: samme vare i et andet tilbud, samme vare uden tilbud eller en lignende vare.
 * Alt, der er sorteret fra på grund af allergi eller kost, holdes ude.
 */
export function alternatives({ item, amount, uses, offer, day, offersByItem, allowed, packsFor, sizeOf }) {
  const options = [];
  const lasts = (other) => canFreeze(other) || daysBetween(day, uses.at(-1)) <= keeps(other);
  const add = (other, need, o, kind, rank) => {
    if (!lasts(other)) return; // kan ikke holde sig, til den skal bruges
    const size = o ? o.amount : other.pack;
    const packs = packsFor(need, size);
    options.push({
      itemId: other.id, kind, rank,
      name: o ? o.offer.name : other.name[0].toUpperCase() + other.name.slice(1),
      amount: sizeOf(packs, other, o?.offer),
      storeId: o?.offer.storeId ?? null, validFrom: o?.offer.validFrom ?? null, validTo: o?.offer.validTo ?? null,
      price: Math.round(packs * (o ? o.offer.price : other.price) * 100) / 100,
      freezeFor: frozenUses(other, uses, day),
      aisle: aisleOf(other.id),
      tip: kind === 'bytte' ? tipFor(item, other) : null,
    });
  };
  // Kan købes samme dag og holde sig, til det skal bruges
  const valid = (other) => (offersByItem.get(other.id) ?? []).filter((o) => o.offer.id !== offer?.id && o.offer.validFrom <= day && o.offer.validTo >= day
    && lasts(other));
  const cheapest = (list, need) => [...list].sort((a, b) => packsFor(need, a.amount) * a.offer.price - packsFor(need, b.amount) * b.offer.price)[0];
  const here = (o) => o.offer.storeId === offer?.storeId;
  const same = valid(item);
  const sameHere = cheapest(same.filter(here), amount);
  const sameElsewhere = cheapest(same.filter((o) => !here(o)), amount);
  if (sameHere) add(item, amount, sameHere, 'samme', 0);
  if (sameElsewhere) add(item, amount, sameElsewhere, 'samme', 3);
  if (offer) add(item, amount, null, 'samme', 2);
  for (const { item: other, factor } of SWAPS[item.id] ?? []) {
    if (!allowed(other)) continue;
    const need = amount * factor;
    const best = cheapest(valid(other).filter(here), need) ?? cheapest(valid(other), need);
    add(other, need, best, 'bytte', best ? (here(best) ? 1 : 4) : 5);
  }
  return options.sort((a, b) => a.rank - b.rank || a.price - b.price).slice(0, 4).map(({ rank, ...o }) => o);
}
