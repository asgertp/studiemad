// Fælles regler for tilbud: datoer i dansk tid, pakkestørrelser og læsbare varenavne.

// Nogle "tilbud" gælder i månedsvis. De priser er for usikre at planlægge efter.
export const MAX_DAYS = 45;

export class OfferError extends Error {}

const local = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Copenhagen', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

export function localDate(value, isEnd) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  const [day, time] = local.format(date).split(' ');
  // Slutter tilbuddet præcis ved midnat, er dagen før den sidste hele dag
  return isEnd && time === '00:00' ? local.format(new Date(date - 1)).split(' ')[0] : day;
}

/** Pakkestørrelse: først fra navnet, ellers udregnet af prisen pr. kg, liter eller stk. */
export function offerSize(o) {
  const m = /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(kg|gram|gr|g|liter|ltr|l|cl|ml|stk)(?![a-zæøå])/i.exec(o.rawName.replace(/(?<!\d)1\/2(?!\d)/, '0,5'));
  if (m) {
    const [unit, factor] = { kg: ['g', 1000], gram: ['g', 1], gr: ['g', 1], g: ['g', 1], liter: ['ml', 1000], ltr: ['ml', 1000], l: ['ml', 1000], cl: ['ml', 10], ml: ['ml', 1], stk: ['stk', 1] }[m[3].toLowerCase()];
    return { amount: Number(m[1] ?? 1) * Number(m[2].replace(',', '.')) * factor, unit };
  }
  const perUnit = Number(o.unitPrice);
  if (perUnit > 0 && o.unitPriceUnit) {
    const [unit, factor] = { kg: ['g', 1000], l: ['ml', 1000], stk: ['stk', 1] }[o.unitPriceUnit] ?? [];
    if (unit) return { amount: Math.round((Number(o.price) / perUnit) * factor), unit };
  }
  if (o.volumeMl > 0) return { amount: o.volumeMl * (o.unitCount || 1), unit: 'ml' };
  if (o.unitCount > 1) return { amount: o.unitCount, unit: 'stk' };
  return null;
}

/** Kort, læsbart navn uden reklametekst: "HK. GRISEKØD 8-12%" -> "Hakket grisekød 8-12%" */
export function cleanName(raw) {
  let name = raw.replace(/\s+/g, ' ').replace(/\/ /g, '/').replace(/\*+$/, '').trim().replace(/\bhk\.\s*/i, 'Hakket ');
  // Punktum efter forkortelser som "el." og "evt." afslutter ikke navnet
  name = name.split(/(?<!\b(?:el|ell|evt|inkl|ca|fx|bl\.a|alm|gl|str|nr|økol?))\.\s|\s(?=flere varianter|pr\. |pris i )/i)[0].replace(/[.\s]+$/, '');
  if (name === name.toUpperCase() || /^Hakket [^a-zæøå]+$/.test(name)) name = name[0].toUpperCase() + name.slice(1).toLowerCase();
  return name.length > 80 ? `${name.slice(0, 77).trimEnd()}…` : name;
}

export function sizeText(size) {
  if (!size) return '';
  const { amount, unit } = size;
  const n = (x) => x.toLocaleString('da-DK', { maximumFractionDigits: 2 });
  if (unit === 'stk') return `${n(amount)} stk.`;
  return amount >= 1000 ? `${n(amount / 1000)} ${unit === 'g' ? 'kg' : 'l'}` : `${n(amount)} ${unit}`;
}
