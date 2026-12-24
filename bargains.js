// Tilbud til højst halv pris. Bruges til beskeder og til mærket på tilbudslisten.
import { catalog } from './catalog.js';
import { matchOffers } from './freeplan.js';

const DEAL = 0.5; // højst halvdelen af den sædvanlige pris
const TOO_GOOD = 0.1; // under en tiendedel er sandsynligvis en fejllæsning

/**
 * Tilbud til højst halv pris, bedste først og kun det billigste pr. vare.
 * Den sædvanlige pris er appens eget skøn pr. kg, liter eller stk., medmindre avisen selv skriver besparelsen.
 */
export function bargains(offers) {
  const best = new Map();
  const add = (key, offer, ratio) => {
    if (ratio > DEAL || ratio < TOO_GOOD) return;
    if (!best.has(key) || ratio < best.get(key).ratio) best.set(key, { offer, ratio, percent: Math.round((1 - ratio) * 20) * 5 });
  };
  const matched = new Set();
  for (const [id, list] of matchOffers(offers)) {
    const item = catalog.get(id);
    for (const { offer, amount } of list) {
      matched.add(offer.id);
      add(id, offer, offer.price / amount / (item.price / item.pack));
    }
  }
  for (const o of offers) if (!matched.has(o.id) && o.price > 0 && o.saved > 0) add(o.id, o, o.price / (o.price + o.saved));
  // "Medister eller hakket gris" er ét tilbud, selv om det dækker to varer
  const seen = new Set();
  return [...best.values()].sort((a, b) => a.ratio - b.ratio).filter(({ offer }) => !seen.has(offer.id) && seen.add(offer.id));
}
