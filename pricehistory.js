// Husker tilbudspriserne, så appen kan sige, om et tilbud er godt i forhold til normalprisen og til tidligere tilbud.
import fs from 'node:fs';
import { judge, record } from './prices.js';

const file = () => process.env.PRISHISTORIK ?? new URL('./prishistorik.json', import.meta.url);
let state = null;
const load = () => (state ??= (() => {
  try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return { since: null, entries: {} }; }
})());

/** Gemmer prisen pr. enhed for hvert tilbud, appen kan genkende. Kendte tilbud gemmes ikke igen. */
export function recordPrices(offers, today, sync = false) {
  const s = load();
  if (!record(s, offers, today)) return;
  if (sync) fs.writeFileSync(file(), JSON.stringify(s));
  else fs.writeFile(file(), JSON.stringify(s), () => {});
}

/** Vurderer tilbuddene. Giver offerId -> { text, good, stockUp } for de tilbud, der kan vurderes. */
export const judgePrices = (offers, catalogItems, today) => judge(load(), offers, catalogItems, today);

/** Hele historikken, som den gemmes. */
export const priceState = () => load();
