// Samler vejledningerne og gør dem klar til opskrifterne.
import a from './guides-1.js';
import b from './guides-2.js';
import c from './guides-3.js';
import d from './guides-4.js';
import { guides as generated } from './retter-5.js';

const UNITS = ['spsk.', 'tsk.', 'dl', 'g', 'terning', 'blade'];

/** "olie 2 spsk., bouillon 1,5 terning" -> [{ id: 'olie', amount: 2, unit: 'spsk.' }, ...] */
function parsePantry(text, title) {
  if (!text.trim()) return [];
  return text.split(/,\s+(?=[a-zæøå]+ \d)/).map((part) => {
    const m = /^([a-zæøå]+) (\d+(?:,\d+)?) (.+?)\.?$/.exec(part.trim());
    const unit = m && UNITS.find((u) => u.replace('.', '') === m[3]);
    if (!unit) throw new Error(`Kan ikke læse "${part}" i vejledningen til "${title}"`);
    return { id: m[1], amount: Number(m[2].replace(',', '.')), unit };
  });
}

const readGuide = (line) => {
  const [title, pantry, steps] = line.split('|');
  if (steps === undefined) throw new Error(`Vejledningen "${title}" mangler felter`);
  return [title, { pantry: parsePantry(pantry, title), steps: steps.split(' / ') }];
};
export const GUIDES = new Map([a, b, c, d].flatMap((text) => text.trim().split('\n')).map(readGuide));
// Familieretterne fra retter-5.js. En håndskrevet vejledning med samme titel går forud
for (const line of generated) {
  const [title, guide] = readGuide(line);
  if (!GUIDES.has(title)) GUIDES.set(title, guide);
}

const fmt = (n) => n.toLocaleString('da-DK', { maximumFractionDigits: 1 });
const half = (n) => Math.max(0.5, Math.round(n * 2) / 2);

// Faste trin, der bruger mængden fra opskriften
const MACROS = {
  ris: (g) => `Skyl ${g} g ris i en sigte. Kog dem i en gryde med ${fmt(half((g * 2) / 100))} dl vand og 1 tsk. salt. Når det koger, skrues ned på svag varme, og risene koger under låg i 12 min. Sluk, og lad dem trække under låg i 5 min.`,
  pasta: (g, item) => `Bring en stor gryde vand i kog med 1 spsk. salt. Kog ${item === 'spaghetti' ? 'spaghettien' : 'pastaen'} efter tiden på pakken, til den er mør, men stadig har lidt bid, og hæld vandet fra.`,
  kartofler: () => 'Skrub kartoflerne, eller skræl dem, hvis skrællen er tyk, og skær store kartofler i halve. Kog dem i letsaltet vand under låg i 15-20 min., efter at vandet koger, til en kniv glider let igennem. Hæld vandet fra.',
  mos: () => 'Skræl kartoflerne, og skær dem i ens stykker. Kog dem i letsaltet vand under låg i 15-20 min., til de er helt møre. Hæld vandet fra, og mos dem med smør og varm mælk. Smag til med salt og peber.',
  bulgur: (g) => `Kog ${g} g bulgur i ${fmt(half((g * 2) / 100))} dl vand med 0,5 tsk. salt under låg ved svag varme i 10-12 min., til vandet er suget op. Lad den trække i 5 min., og løsn den med en gaffel.`,
  couscous: (g) => `Kom ${g} g couscous i en skål, og hæld ${fmt(half((g * 1.25) / 100))} dl kogende vand med 0,5 tsk. salt over. Læg et låg på, lad den trække i 5 min., og løsn den med en gaffel.`,
  nudler: () => 'Kog nudlerne i kogende vand efter tiden på pakken, typisk 3-4 min. Hæld vandet fra, og skyl dem kort i koldt vand, så de ikke klistrer sammen.',
};
const MACRO_ITEMS = { ris: ['ris'], pasta: ['pasta', 'spaghetti'], kartofler: ['kartofler'], mos: ['kartofler'], bulgur: ['bulgur'], couscous: ['couscous'], nudler: ['nudler'] };

/** Sætter mængder på basisvarerne og udfylder de faste trin. */
export function applyGuide(title, items) {
  const guide = GUIDES.get(title);
  if (!guide) return { items, steps: null };
  const list = items.map((i) => ({ ...i }));
  for (const p of guide.pantry) {
    const found = list.find((i) => i.item.id === p.id);
    if (found) Object.assign(found, { amount: p.amount, unit: p.unit });
    else list.push({ item: p.id, amount: p.amount, unit: p.unit, added: true });
  }
  const steps = guide.steps.map((step) => step.replace(/\{(\w+)\}/g, (_, name) => {
    const use = list.find((i) => MACRO_ITEMS[name]?.includes(i.item.id));
    if (!MACROS[name] || !use) throw new Error(`"{${name}}" passer ikke til "${title}"`);
    return MACROS[name](use.amount, use.item.id);
  }));
  return { items: list, steps };
}
