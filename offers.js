import { OfferError } from './vareinfo.js';
import { enabled as webEnabled, leafletStatus, webOffers } from './etilbudsavis.js';
import { notifyDevices } from './notify.js';
import { selectedStores } from './selection.js';

// Med ETILBUDSAVIS=1 i .env bruges eTilbudsavis' rigtige tilbud. Ellers bruges de opdigtede eksempler herunder (til testene).
const isLive = () => webEnabled();

export const stores = [
  { id: 'netto', name: 'Netto', color: '#f5c400' },
  { id: 'rema', name: 'REMA 1000', color: '#1d5fa8' },
  { id: 'lidl', name: 'Lidl', color: '#0b7bc1' },
  { id: 'foetex', name: 'Føtex', color: '#1c3f6e' },
  { id: 'bilka', name: 'Bilka', color: '#35a8e0' },
  { id: 'coop365', name: '365discount', color: '#0a7a3b' },
  { id: 'superbrugsen', name: 'SuperBrugsen', color: '#c8102e' },
  { id: 'meny', name: 'MENY', color: '#a01c2c' },
  { id: 'loevbjerg', name: 'Løvbjerg', color: '#e2571e' },
  { id: 'kvickly', name: 'Kvickly', color: '#d6232a' },
  { id: 'brugsen', name: 'Brugsen', color: '#b3001b' },
  { id: 'spar', name: 'SPAR', color: '#00833e' },
  { id: 'minkoebmand', name: 'Min Købmand', color: '#8a5a2b' },
  { id: 'letkoeb', name: 'LET-KØB', color: '#6a3fa0' },
  { id: 'nemlig', name: 'nemlig', color: '#e87722' },
  { id: 'woltmarket', name: 'Wolt Market', color: '#00a5cf' },
  { id: 'motatos', name: 'Motatos', color: '#e6007e' },
];

// [butik, vare, mængde, pris, kategori] for henholdsvis denne og næste uge
const weeks = [
  [
    ['netto', 'Hakket oksekød 8-12 %', '500 g', 39, 'Kød'],
    ['netto', 'Gulerødder', '1 kg', 8, 'Grønt'],
    ['netto', 'Fuldkornspasta', '500 g', 9, 'Kolonial'],
    ['netto', 'Skyr naturel', '1 kg', 20, 'Mejeri'],
    ['rema', 'Kyllingebrystfilet', '700 g', 55, 'Kød'],
    ['rema', 'Broccoli', '500 g', 10, 'Grønt'],
    ['rema', 'Hakkede tomater', '3 x 400 g', 15, 'Kolonial'],
    ['rema', 'Æg, skrabe', '10 stk.', 22, 'Mejeri'],
    ['lidl', 'Laksefilet', '400 g', 59, 'Fisk'],
    ['lidl', 'Kartofler', '2 kg', 15, 'Grønt'],
    ['lidl', 'Feta', '200 g', 14, 'Mejeri'],
    ['foetex', 'Svinemørbrad', '500 g', 45, 'Kød'],
    ['foetex', 'Champignon', '400 g', 15, 'Grønt'],
    ['foetex', 'Jasminris', '1 kg', 18, 'Kolonial'],
    ['bilka', 'Hel kylling', '1400 g', 49, 'Kød'],
    ['bilka', 'Peberfrugter', '3 stk.', 14, 'Grønt'],
    ['bilka', 'Revet mozzarella', '400 g', 28, 'Mejeri'],
    ['coop365', 'Røde linser', '500 g', 13, 'Kolonial'],
    ['coop365', 'Løg', '1 kg', 8, 'Grønt'],
    ['coop365', 'Kokosmælk', '400 ml', 8, 'Kolonial'],
    ['superbrugsen', 'Torskefilet, frost', '400 g', 45, 'Fisk'],
    ['superbrugsen', 'Porrer', '500 g', 12, 'Grønt'],
    ['superbrugsen', 'Rugbrød', '1 kg', 18, 'Brød'],
    ['meny', 'Flanksteak', '600 g', 89, 'Kød'],
    ['meny', 'Spinat', '200 g', 15, 'Grønt'],
    ['loevbjerg', 'Nakkekoteletter', '800 g', 49, 'Kød'],
    ['loevbjerg', 'Spidskål', '1 stk.', 10, 'Grønt'],
  ],
  [
    ['netto', 'Kyllingelår', '1 kg', 35, 'Kød'],
    ['netto', 'Hvidkål', '1 stk.', 10, 'Grønt'],
    ['netto', 'Kikærter', '3 x 400 g', 15, 'Kolonial'],
    ['rema', 'Hakket grisekød', '500 g', 25, 'Kød'],
    ['rema', 'Kartofler', '2 kg', 14, 'Grønt'],
    ['rema', 'Smør', '200 g', 18, 'Mejeri'],
    ['lidl', 'Kalkunbryst', '500 g', 45, 'Kød'],
    ['lidl', 'Squash', '2 stk.', 10, 'Grønt'],
    ['lidl', 'Tortillas', '8 stk.', 12, 'Brød'],
    ['foetex', 'Laksefilet', '500 g', 75, 'Fisk'],
    ['foetex', 'Blomkål', '1 stk.', 14, 'Grønt'],
    ['foetex', 'Cremefraiche 18 %', '500 ml', 14, 'Mejeri'],
    ['bilka', 'Oksetern', '600 g', 65, 'Kød'],
    ['bilka', 'Gulerødder', '2 kg', 14, 'Grønt'],
    ['coop365', 'Tofu', '300 g', 18, 'Vegetar'],
    ['coop365', 'Wokgrønt, frost', '750 g', 16, 'Grønt'],
    ['coop365', 'Nudler', '400 g', 10, 'Kolonial'],
    ['superbrugsen', 'Medisterpølse', '800 g', 39, 'Kød'],
    ['superbrugsen', 'Rødbeder', '1 kg', 12, 'Grønt'],
    ['meny', 'Rejer, pillede', '300 g', 49, 'Fisk'],
    ['meny', 'Cherrytomater', '500 g', 18, 'Grønt'],
    ['loevbjerg', 'Hakket kalv og flæsk', '500 g', 35, 'Kød'],
    ['loevbjerg', 'Søde kartofler', '1 kg', 15, 'Grønt'],
  ],
];

// Lokal dato som ÅÅÅÅ-MM-DD (toISOString ville give UTC-datoen)
export const isoDate = (d) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');

/** Tilbuddene fra eTilbudsavis med status for hver butik. */
async function allOffers() {
  const web = await webOffers();
  if (!web.offers.length && !web.loading) throw new OfferError('Tilbuddene kunne ikke hentes fra eTilbudsavis. Prøv igen senere.');
  let warning = web.failed ? 'eTilbudsavis svarede ikke, så tilbuddene kan være gamle. Appen prøver igen om en time.' : null;
  if (web.loading) {
    const { done: ready, total } = web.progress ?? {};
    warning = `Henter de nye tilbudsaviser${total ? ` (${ready} af ${total} valgte butikker er færdige)` : ''}. Listen opdateres af sig selv.`;
  }
  return {
    offers: web.offers, leaflets: web.leaflets, status: web.status ?? {}, warning, loading: Boolean(web.loading),
    sources: web.updatedAt ? [{ name: 'eTilbudsavis', updatedAt: web.updatedAt }] : [],
  };
}

/** Ser efter, om nyvalgte butikker skal hentes. */
export const checkNow = () => { if (isLive()) allOffers().catch((err) => console.error('Opdatering:', err.message)); };

let runCheck = () => {};
export const notifyNow = () => runCheck();

/** Holder tilbuddene opdateret, så længe appen kører, også når ingen bruger den. */
export function keepUpdated() {
  if (!isLive()) return;
  const check = async () => {
    try {
      const { stores: list, loading } = await getStores();
      const selected = selectedStores() ?? [];
      // Vent med beskeder, til de valgte butikker er scannet færdigt
      if (loading || !selected.length) return;
      const { offers } = await allOffers();
      await notifyDevices({ stores: list.filter((s) => selected.includes(s.id)), offers, today: isoDate(new Date()) });
    } catch (err) { console.error('Opdatering:', err.message); }
  };
  runCheck = check;
  check();
  setInterval(check, 15 * 60e3).unref();
}

/** Butikker med antal gældende eller kommende tilbud, samt oplysninger om kilderne. */
export async function getStores() {
  if (!isLive()) return { stores, isExampleData: true };
  const today = isoDate(new Date());
  try {
    const { offers, leaflets, status, ...info } = await allOffers();
    const current = offers.filter((x) => x.validTo >= today);
    return {
      stores: stores.map((s) => ({
        ...s,
        offerCount: current.filter((x) => x.storeId === s.id).length,
        status: status[s.id] ?? null,
        leaflet: leaflets[s.id] ? leafletStatus(leaflets[s.id], today) : null,
      })),
      isExampleData: false, ...info,
    };
  } catch (err) {
    return { stores, isExampleData: false, warning: err.message };
  }
}

/** Tilbud i de valgte butikker, som gælder mindst én dag i perioden. */
export async function getOffers({ storeIds, from, to, today = new Date() }) {
  if (isLive()) {
    const { offers } = await allOffers();
    return offers.filter((o) => storeIds.includes(o.storeId) && o.validFrom <= to && o.validTo >= from);
  }
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  return weeks.flatMap((offers, w) => {
    const day = (n) => isoDate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + w * 7 + n));
    const [validFrom, validTo] = [day(0), day(6)];
    if (validFrom > to || validTo < from) return [];
    return offers
      .map(([storeId, name, size, price, category], i) => ({
        id: `u${w}-${i}`, storeId, name, size, price, category, validFrom, validTo,
      }))
      .filter((o) => storeIds.includes(o.storeId));
  });
}
