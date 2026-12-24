// Beregninger på prishistorikken uden filer, så de kan køre både på computeren og på telefonen.
// state: { since, entries: { "tilbudsId:vareId": { item, unit, storeId, from } } }
import { matchOffers } from './freeplan.js';
import { keeps } from './storage.js';

/** Gemmer prisen pr. enhed for hvert tilbud, appen kan genkende. Giver true, hvis noget er ændret. */
export function record(s, offers, today) {
  let changed = false;
  for (const [id, list] of matchOffers(offers)) {
    for (const { offer, amount } of list) {
      const key = `${offer.id}:${id}`;
      if (s.entries[key]) continue;
      s.entries[key] = { item: id, unit: offer.price / amount, storeId: offer.storeId, from: offer.validFrom ?? today };
      changed = true;
    }
  }
  s.since ??= today;
  // Kun de seneste 4 måneder er interessante
  const cut = new Date(Date.parse(today) - 120 * 864e5).toISOString().slice(0, 10);
  for (const [key, e] of Object.entries(s.entries)) if (e.from < cut) { delete s.entries[key]; changed = true; }
  return changed;
}

/** Vurderer tilbuddene. Giver offerId -> { text, good, stockUp } for de tilbud, der kan vurderes. */
export function judge(s, offers, catalogItems, today) {
  const cut = new Date(Date.parse(today) - 84 * 864e5).toISOString().slice(0, 10);
  // "Laveste pris" siges først, når appen har set priserne i mindst to uger
  const longEnough = s.since && Date.parse(today) - Date.parse(s.since) >= 14 * 864e5;
  const verdicts = new Map();
  for (const [id, list] of matchOffers(offers)) {
    const item = catalogItems.get(id);
    const normal = item.price / item.pack;
    for (const { offer, amount } of list) {
      const unit = offer.price / amount;
      const ratio = unit / normal;
      const earlier = Object.entries(s.entries).filter(([key, e]) => e.item === id && e.from >= cut && e.from < (offer.validFrom ?? today) && !key.startsWith(`${offer.id}:`)).map(([, e]) => e.unit);
      const lowest = longEnough && earlier.length >= 3 && unit <= Math.min(...earlier) * 1.001;
      let verdict;
      if (lowest) verdict = { text: `Laveste pris på ${item.name}, appen har set siden ${s.since.slice(8, 10)}/${Number(s.since.slice(5, 7))}`, good: true };
      else if (ratio <= 0.7) verdict = { text: `God pris: ca. ${Math.round((1 - ratio) * 100)} % under normalprisen for ${item.name}`, good: true };
      else if (ratio >= 0.95) verdict = { text: 'Omtrent normalpris', good: false };
      else continue;
      // Holdbare varer kan købes ind til senere, når de er billige
      verdict.stockUp = verdict.good && keeps(item) >= 180;
      const old = verdicts.get(offer.id);
      if (!old || (verdict.good && !old.good)) verdicts.set(offer.id, verdict);
    }
  }
  return verdicts;
}
