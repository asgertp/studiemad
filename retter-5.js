// Retter bygget som familier: én gennemprøvet fremgangsmåde (fx wok, thaikarry, tærte eller bulgursalat),
// lavet med forskellige slags kød, fisk, bønner og grønt. Hver kombination får sin egen titel, mængder
// og vejledning. Mængder er til 4 personer. Retter, der allerede findes med samme navn, springes over.

const join = (...parts) => parts.filter(Boolean).join(' ');
const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} og ${words.at(-1)}`);

// --- Protein ---
// sear: steges først og tages op (back: kommes tilbage). simmer: kommes rå i saucen og simrer med.
// late: kommes i til sidst. salad: tilberedes til salat, sandwich og wrap.
const P = {
  kylling: { id: 'kyllingebryst', amt: 600, name: 'kylling', prep: 'Skær kyllingen i mundrette stykker.',
    sear: 'Steg kyllingen i halvdelen af olien ved høj varme i 5-6 min., til den er gennemstegt, og tag den op.',
    back: 'Kom kyllingen tilbage, og varm den igennem.', simmer: 'Tilsæt kyllingen, og vend den rundt i 2 min.',
    salad: 'Steg kyllingebrysterne hele i lidt olie ved middel varme i 6-7 min. på hver side, til de er gennemstegte. Lad dem hvile, og skær dem i strimler.' },
  kalkun: { id: 'kalkun', amt: 600, name: 'kalkun', prep: 'Skær kalkunen i strimler.',
    sear: 'Steg kalkunen i halvdelen af olien ved høj varme i 4-5 min., til den er gennemstegt, og tag den op.',
    back: 'Kom kalkunen tilbage, og varm den igennem.', simmer: 'Tilsæt kalkunen, og vend den rundt i 2 min.',
    salad: 'Steg kalkunen i lidt olie ved middel varme i 4-5 min. på hver side, til den er gennemstegt. Lad den hvile, og skær den i strimler.' },
  svin: { id: 'mørbrad', amt: 500, name: 'svinemørbrad', prep: 'Skær mørbraden i tynde skiver.',
    sear: 'Steg kødet i halvdelen af olien ved høj varme i 3-4 min., til det er gennemstegt, og tag det op.',
    back: 'Kom kødet tilbage, og varm det igennem.', simmer: 'Tilsæt kødet, og vend det rundt i 2 min.' },
  okse: { id: 'flanksteak', amt: 500, name: 'oksekød', prep: 'Skær kødet i tynde strimler på tværs af fibrene.',
    sear: 'Steg kødet i halvdelen af olien ved meget høj varme i 2-3 min., så det er brunt udenpå, og tag det op.',
    back: 'Kom kødet tilbage, og varm det igennem.' },
  hakketokse: { id: 'hakketokse', amt: 500, name: 'hakket oksekød', prep: '',
    sear: 'Brun kødet i halvdelen af olien ved høj varme i 5-6 min., og del det med en paletkniv, til det er smuldret og gennemstegt.' },
  hakketsvin: { id: 'hakketsvin', amt: 500, name: 'hakket svinekød', prep: '',
    sear: 'Brun kødet i halvdelen af olien ved høj varme i 5-6 min., og del det med en paletkniv, til det er smuldret og gennemstegt.' },
  hakketkylling: { id: 'hakketkylling', amt: 500, name: 'hakket kylling', prep: '',
    sear: 'Brun kødet i halvdelen af olien ved høj varme i 5-6 min., og del det med en paletkniv, til det er smuldret og gennemstegt.' },
  rejer: { id: 'rejer', amt: 300, name: 'rejer', prep: 'Lad rejerne dryppe godt af.',
    late: 'Vend rejerne i til sidst, og varm dem igennem i 1-2 min. De må ikke koge længe, så bliver de seje.',
    salad: 'Lad rejerne dryppe godt af i en sigte.' },
  laks: { id: 'laks', amt: 500, name: 'laks', prep: 'Skær laksen i 4 stykker, og drys dem med salt.',
    sear: 'Steg laksestykkerne i halvdelen af olien ved middel varme i 3 min. på hver side, til de er lige gennemstegte, og tag dem op.',
    back: 'Del laksen i store stykker, og læg dem ovenpå.',
    late: 'Skær laksen i tern, læg dem i saucen, og lad dem simre i 5-6 min., til de er lige gennemkogte.',
    salad: 'Steg laksen i lidt olie ved middel varme i 3 min. på hver side, til den er lige gennemstegt, og del den i stykker.' },
  torsk: { id: 'torsk', amt: 500, name: 'torsk', prep: 'Skær torsken i store tern, og drys dem med salt.',
    late: 'Læg torsken i saucen, og lad den simre ved svag varme i 5-6 min., til den er hvid hele vejen igennem.' },
  tofu: { id: 'tofu', amt: 450, name: 'tofu', prep: 'Skær tofuen i tern, og dup dem tørre i et rent viskestykke.',
    sear: 'Steg tofuen i halvdelen af olien ved middel til høj varme i 8 min., og vend den, til den er gylden, og tag den op.',
    back: 'Kom tofuen tilbage, og vend den forsigtigt.' },
  kikærter: { id: 'kikærter', amt: 480, name: 'kikærter', prep: 'Skyl kikærterne i en sigte.',
    late: 'Tilsæt kikærterne, og varm dem igennem i 3 min.', salad: 'Skyl kikærterne i en sigte, og lad dem dryppe af.' },
  sortebønner: { id: 'sortebønner', amt: 480, name: 'sorte bønner', prep: 'Skyl bønnerne i en sigte.',
    late: 'Tilsæt bønnerne, og varm dem igennem i 3 min.' },
  bacon: { id: 'bacon', amt: 200, name: 'bacon', prep: 'Skær bacon i strimler.',
    sear: 'Steg bacon sprødt på en tør pande, og tag det op på køkkenrulle.', back: 'Drys bacon over til sidst.' },
  skinke: { id: 'skinke', amt: 200, name: 'skinke', prep: 'Skær skinken i strimler.',
    late: 'Vend skinken i til sidst.', salad: 'Skær skinken i strimler.' },
  pølser: { id: 'pølser', amt: 400, name: 'pølser', prep: 'Skær pølserne i skiver.',
    sear: 'Steg pølserne i halvdelen af olien ved middel varme i 4-5 min., til de er brune, og tag dem op.',
    back: 'Kom pølserne tilbage, og varm dem igennem.' },
  chorizo: { id: 'chorizo', amt: 150, name: 'chorizo', prep: 'Skær chorizoen i tynde skiver.',
    sear: 'Steg chorizoen ved middel varme i 2-3 min., til den har afgivet fedt, og tag den op.',
    back: 'Kom chorizoen tilbage.' },
  tun: { id: 'tun', amt: 240, name: 'tun', prep: 'Hæld væden fra tunen.',
    late: 'Vend tunen i til sidst, og varm den forsigtigt igennem.', salad: 'Hæld væden fra tunen, og del den i stykker med en gaffel.' },
  halloumi: { id: 'halloumi', amt: 400, name: 'halloumi', prep: 'Skær halloumien i skiver.',
    sear: 'Steg halloumien i halvdelen af olien ved middel varme i 2 min. på hver side, til den er gylden, og tag den op.',
    back: 'Læg halloumien ovenpå.', salad: 'Skær halloumien i skiver, steg dem gyldne i lidt olie i 2 min. på hver side, og skær dem i tern.' },
  æg: { id: 'æg', amt: 6, name: 'æg', salad: 'Kog æggene i 9 min., køl dem af i koldt vand, pil dem, og skær dem i både.' },
  feta: { id: 'feta', amt: 200, name: 'feta', salad: 'Smuldr fetaen.' },
  mozzarella: { id: 'mozzarella', amt: 250, name: 'mozzarella', salad: 'Riv mozzarellaen i små stykker.' },
};

// --- Grønt ---
// def: bestemt form. obj/sub: den/det/dem og den/det/de. wok og simmer: minutter.
// soft: grønt, der kun skal varmes eller falde sammen. raw: klargøring til salat og sandwich.
const V = {
  broccoli: { id: 'broccoli', amt: 400, name: 'broccoli', def: 'broccolien', obj: 'den', sub: 'den', wok: 4, simmer: 6,
    prep: 'Del broccolien i små buketter, og skær stilken i tynde skiver.', oven: 15,
    raw: 'Del broccolien i små buketter, kog dem i 2 min., og skyl dem i koldt vand.' },
  peberfrugt: { id: 'peberfrugt', amt: 2, name: 'peberfrugt', def: 'peberfrugterne', obj: 'dem', sub: 'de', wok: 3, simmer: 8,
    prep: 'Fjern kernerne fra peberfrugterne, og skær dem i strimler.', oven: 25, raw: 'Fjern kernerne fra peberfrugterne, og skær dem i tern.' },
  spidskål: { id: 'spidskål', amt: 0.5, name: 'spidskål', def: 'spidskålen', obj: 'den', sub: 'den', wok: 3,
    prep: 'Snit spidskålen i strimler.', raw: 'Snit spidskålen meget fint.' },
  champignon: { id: 'champignon', amt: 300, name: 'champignon', def: 'champignonerne', obj: 'dem', sub: 'de', wok: 4, simmer: 8,
    prep: 'Skær champignonerne i skiver.' },
  bønner: { id: 'bønner', amt: 300, name: 'grønne bønner', def: 'bønnerne', obj: 'dem', sub: 'de', wok: 5, simmer: 8,
    prep: 'Skær bønnerne i stykker på 3 cm.' },
  squash: { id: 'squash', amt: 1, name: 'squash', def: 'squashen', obj: 'den', sub: 'den', wok: 4, simmer: 8,
    prep: 'Skær squashen i halve skiver.', oven: 25 },
  gulerødder: { id: 'gulerødder', amt: 300, name: 'gulerødder', def: 'gulerødderne', obj: 'dem', sub: 'de', wok: 5, simmer: 12,
    prep: 'Skræl gulerødderne, og skær dem i tynde stave.', oven: 40 },
  wokgrønt: { id: 'wokgrønt', amt: 500, name: 'wokgrøntsager', def: 'wokgrøntsagerne', obj: 'dem', sub: 'de', wok: 5, prep: '' },
  blomkål: { id: 'blomkål', amt: 0.5, name: 'blomkål', def: 'blomkålen', obj: 'den', sub: 'den', simmer: 10,
    prep: 'Del blomkålen i små buketter.', oven: 30 },
  aubergine: { id: 'aubergine', amt: 1, name: 'aubergine', def: 'auberginen', obj: 'den', sub: 'den', wok: 8, simmer: 15,
    prep: 'Skær auberginen i tern på 2 cm.' },
  sødkartofler: { id: 'sødkartofler', amt: 500, name: 'søde kartofler', def: 'de søde kartofler', obj: 'dem', sub: 'de', simmer: 15,
    prep: 'Skræl de søde kartofler, og skær dem i tern på 2 cm.' },
  græskar: { id: 'græskar', amt: 0.5, name: 'græskar', def: 'græskarret', obj: 'det', sub: 'det', simmer: 15,
    prep: 'Skræl græskarret, fjern kernerne, og skær det i tern på 2 cm.' },
  kartofler: { id: 'kartofler', amt: 600, name: 'kartofler', def: 'kartoflerne', obj: 'dem', sub: 'de', simmer: 15,
    prep: 'Skræl kartoflerne, og skær dem i tern på 2 cm.' },
  porrer: { id: 'porrer', amt: 300, name: 'porrer', def: 'porrerne', obj: 'dem', sub: 'de', wok: 4, simmer: 8,
    prep: 'Skær porrerne i tynde ringe, og skyl dem grundigt.', oven: 25 },
  cherrytomater: { id: 'cherrytomater', amt: 250, name: 'cherrytomater', def: 'tomaterne', obj: 'dem', sub: 'de', wok: 2,
    prep: 'Halvér tomaterne.', raw: 'Halvér tomaterne.' },
  spinat: { id: 'spinat', amt: 200, name: 'spinat', prep: '', soft: 'Vend spinaten i, og lad den falde sammen i 1-2 min.',
    raw: 'Skyl spinaten, og hak den groft.' },
  ærter: { id: 'ærter', amt: 300, name: 'ærter', prep: '', soft: 'Tilsæt ærterne, og varm dem igennem i 2-3 min.',
    raw: 'Hæld kogende vand over ærterne, og lad dem dryppe af.' },
  majs: { id: 'majs', amt: 285, name: 'majs', prep: 'Hæld væden fra majsen.', soft: 'Tilsæt majsen, og varm den igennem.',
    raw: 'Hæld væden fra majsen.' },
  avocado: { id: 'avocado', amt: 2, name: 'avocado', raw: 'Skær avocadoerne i tern lige før servering.' },
  agurk: { id: 'agurk', amt: 1, name: 'agurk', raw: 'Skær agurken i tern.' },
  tomater: { id: 'tomater', amt: 250, name: 'tomat', raw: 'Skær tomaterne i skiver.' },
  pastinak: { id: 'pastinak', amt: 400, name: 'pastinak', def: 'pastinakkerne', obj: 'dem', sub: 'de',
    prep: 'Skræl pastinakkerne, og skær dem i stave.', oven: 40 },
  rødbeder: { id: 'rødbeder', amt: 400, name: 'rødbeder', def: 'rødbederne', obj: 'dem', sub: 'de',
    prep: 'Skræl rødbederne, og skær dem i både.', oven: 40 },
};

// Grøntsagen steges i panden med andre smagsgivere
function fry(v, extras = []) {
  if (v.soft) return join(extras.length ? `Tilsæt ${list(extras)}, og steg i 1 min.` : '', v.soft);
  return `Tilsæt ${list([...extras, v.def])}, og steg ${v.obj} i ${v.wok} min., til ${v.sub} har lidt bid.`;
}

const out = [];
const seen = new Set();
function add({ family, type, cuisine, title, minutes, items, pantry, steps }) {
  if (seen.has(title)) return;
  seen.add(title);
  const amounts = new Map();
  for (const [id, amt] of items) if (amt) amounts.set(id, (amounts.get(id) ?? 0) + amt);
  const pantryIds = pantry ? pantry.split(/,\s+(?=[a-zæøå]+ \d)/).map((p) => p.trim().split(' ')[0]) : [];
  const parts = [...[...amounts].map(([id, amt]) => `${id} ${Math.round(amt * 100) / 100}`), ...pantryIds];
  const clean = steps.map((s) => s.trim()).filter(Boolean);
  out.push({
    title, type, family, cuisine,
    line: `${title}|${minutes}|${parts.join(', ')}|Se vejledningen.`,
    guide: `${title}|${pantry}|${clean.join(' / ')}`,
  });
}
const each = (ps, vs, fn) => { for (const p of ps) for (const v of vs) fn(P[p], V[v]); };
const it = (p) => [p.id, p.amt];
const veg = (v) => [v.id, v.amt];

// 1. Wok med ris
each(['kylling', 'svin', 'okse', 'hakketsvin', 'hakketkylling', 'rejer', 'tofu', 'kalkun'],
  ['broccoli', 'peberfrugt', 'spidskål', 'champignon', 'bønner', 'squash', 'gulerødder', 'wokgrønt'], (p, v) => add({
    family: 'wok', type: 'aftensmad', cuisine: 'asiatisk', minutes: 30, title: `Wok med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['ris', 300], ['forårsløg', 1], ['hvidløg', 2], ['ingefær', 20], ['soja', 60]],
    pantry: 'olie 3 spsk., honning 1 spsk., mel 1 spsk.',
    steps: ['{ris}',
      join(p.prep, v.prep, 'Pil og hak hvidløget, riv ingefæren, og snit forårsløgene.'),
      'Rør soja, honning, mel og 1 dl vand sammen til en sauce.',
      p.sear ?? '',
      join('Varm resten af olien i panden ved høj varme.', fry(v, ['hvidløg', 'ingefær'])),
      join(p.back ?? p.late ?? '', 'Hæld saucen over, og lad det koge i 1 min., til saucen er blank og tyk.'),
      'Drys med forårsløg, og server med risene.'],
  }));

// 2. Stegte nudler
each(['kylling', 'svin', 'okse', 'hakketsvin', 'rejer', 'tofu', 'kalkun', 'hakketkylling'],
  ['broccoli', 'peberfrugt', 'spidskål', 'champignon', 'bønner', 'gulerødder', 'squash'], (p, v) => add({
    family: 'nudler', type: 'aftensmad', cuisine: 'asiatisk', minutes: 30, title: `Stegte nudler med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['nudler', 300], ['æg', 2], ['forårsløg', 1], ['hvidløg', 2], ['soja', 60]],
    pantry: 'olie 3 spsk., sukker 1 tsk., chili 0,5 tsk.',
    steps: ['{nudler}',
      join(p.prep, v.prep, 'Pil og hak hvidløget, og snit forårsløgene.'),
      p.sear ?? '',
      join('Varm resten af olien i panden ved høj varme.', fry(v, ['hvidløg', 'chili'])),
      'Skub grøntsagerne til side, slå æggene ud i panden, og rør dem rundt, til de er stivnede.',
      join('Tilsæt nudler, soja og sukker, og vend det hele godt sammen i 2 min.', p.back ?? p.late ?? ''),
      'Drys med forårsløg, og server straks.'],
  }));

// 3. Thaikarry med kokosmælk
each(['kylling', 'kalkun', 'svin', 'rejer', 'laks', 'torsk', 'tofu', 'kikærter'],
  ['broccoli', 'squash', 'peberfrugt', 'bønner', 'aubergine', 'spinat', 'sødkartofler', 'græskar'], (p, v) => add({
    family: 'thaikarry', type: 'aftensmad', cuisine: 'asiatisk', minutes: 35, title: `Thaikarry med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['karrypasta', 60], ['kokosmælk', 400], ['løg', 100], ['lime', 1], ['ris', 300], ['soja', 20]],
    pantry: 'olie 2 spsk., sukker 1 tsk.',
    steps: ['{ris}',
      join(p.prep, v.prep, 'Pil løget, og skær det i tynde både.'),
      p.late ? '' : p.simmer ? '' : p.sear,
      join('Steg karrypastaen i resten af olien i en gryde i 1 min., til den dufter.', p.late ? '' : p.simmer ?? ''),
      `Tilsæt kokosmælk, ${list([...(v.soft ? [] : [v.def]), 'løg', 'soja', 'sukker', '1 dl vand'])}. Lad karryen simre i ${Math.max(v.simmer ?? 10, 10)} min., til grøntsagerne er møre.`,
      join(v.soft ?? '', p.late ?? (p.simmer ? '' : p.back)),
      'Smag til med saft fra limen og salt, og server karryen med risene.'],
  }));

// 4. Indisk karrygryde
each(['kylling', 'kalkun', 'hakketokse', 'kikærter', 'rejer', 'torsk'],
  ['blomkål', 'spinat', 'sødkartofler', 'kartofler', 'ærter', 'broccoli', 'aubergine', 'squash'], (p, v) => add({
    family: 'karrygryde', type: 'aftensmad', cuisine: 'indisk', minutes: 40, title: `Karrygryde med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['flåede', 400], ['yoghurt', 200], ['løg', 200], ['hvidløg', 3], ['ingefær', 20], ['ris', 300]],
    pantry: 'olie 2 spsk., karry 3 tsk., spidskommen 1 tsk.',
    steps: ['{ris}',
      join(p.prep, v.prep, 'Pil og hak løg og hvidløg, og riv ingefæren.'),
      p.late || p.simmer ? '' : p.sear,
      join('Svits løg, hvidløg og ingefær i resten af olien ved middel varme i 6-8 min., til løget er blødt. Rør karry og spidskommen i, og steg i 1 min.', p.late ? '' : p.simmer ?? ''),
      `Tilsæt de hakkede tomater, ${v.soft ? '' : `${v.def}, `}1 dl vand og 1 tsk. salt. Lad gryden simre under låg i ${Math.max(v.simmer ?? 10, 12)} min., til grøntsagerne er møre.`,
      join(v.soft ?? '', p.late ?? ''),
      'Tag gryden af varmen, rør yoghurten i, og smag til med salt. Server med risene.'],
  }));

// 5. Pasta i flødesauce
each(['kylling', 'bacon', 'laks', 'rejer', 'skinke', 'kalkun', 'pølser'],
  ['broccoli', 'spinat', 'champignon', 'squash', 'ærter', 'porrer', 'cherrytomater', 'peberfrugt'], (p, v) => add({
    family: 'flødepasta', type: 'aftensmad', cuisine: 'italiensk', minutes: 30, title: `Pasta med ${p.name} og ${v.name} i flødesauce`,
    items: [it(p), veg(v), ['pasta', 400], ['fløde', 250], ['hårdost', 50], ['hvidløg', 2], ['løg', 100]],
    pantry: 'olie 2 spsk., bouillon 0,5 terning',
    steps: [join(p.prep, v.prep, 'Pil og hak løg og hvidløg.'),
      p.late && p.id !== 'laks' ? '' : p.id === 'laks' ? '' : p.sear,
      join('Svits løg og hvidløg i resten af olien i 3 min.', v.soft ? '' : `Tilsæt ${v.def}, og steg ${v.obj} i ${v.wok ?? 4} min.`),
      join('Hæld fløden på, smuldr bouillonterningen i, og lad saucen koge ind i 4-5 min.', v.soft ?? ''),
      join(p.id === 'laks' ? p.late : p.back ?? p.late ?? '', 'Rør det meste af osten i, og smag til med peber.'),
      '{pasta}',
      'Vend pastaen i saucen, og drys med resten af osten.'],
  }));

// 6. Pasta i tomatsauce
each(['hakketokse', 'hakketsvin', 'kylling', 'pølser', 'chorizo', 'tun', 'bacon', 'kikærter'],
  ['squash', 'aubergine', 'peberfrugt', 'champignon', 'spinat', 'gulerødder', 'broccoli'], (p, v) => add({
    family: 'tomatpasta', type: 'aftensmad', cuisine: 'italiensk', minutes: 35, title: `Pasta med ${p.name} og ${v.name} i tomatsauce`,
    items: [it(p), veg(v), ['pasta', 400], ['flåede', 800], ['løg', 100], ['hvidløg', 2], ['hårdost', 40]],
    pantry: 'olie 2 spsk., oregano 1 tsk., sukker 0,5 tsk.',
    steps: [join(p.prep, v.prep, 'Pil og hak løg og hvidløg.'),
      p.late ? '' : p.sear,
      join('Svits løg og hvidløg i resten af olien i 3 min.', v.soft ? '' : `Tilsæt ${v.def}, og steg ${v.obj} i ${v.wok ?? 5} min.`),
      'Tilsæt de hakkede tomater, oregano, sukker og 0,5 tsk. salt. Lad saucen simre i 15 min., til den er tyk.',
      join(v.soft ?? '', p.back ?? p.late ?? '', 'Smag saucen til med salt og peber.'),
      '{pasta}',
      'Vend pastaen i saucen, og server med revet ost.'],
  }));

// 7. Pestopasta
each(['kylling', 'laks', 'rejer', 'bacon', 'kikærter', 'kalkun'],
  ['broccoli', 'ærter', 'spinat', 'cherrytomater', 'squash', 'bønner'], (p, v) => add({
    family: 'pestopasta', type: 'aftensmad', cuisine: 'italiensk', minutes: 25, title: `Pestopasta med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['pasta', 400], ['pesto', 120], ['hårdost', 30]],
    pantry: 'olie 2 spsk.',
    steps: [join(p.prep, v.prep),
      p.sear ?? '',
      join('Varm resten af olien i panden.', v.soft ? v.soft : `Steg ${v.def} i ${v.wok ?? 4} min., til ${v.sub} har lidt bid.`, p.sear ? '' : p.late),
      '{pasta}',
      'Gem 1 dl af kogevandet, før du hælder vandet fra.',
      join('Vend pastaen med pesto, lidt af kogevandet og grøntsagerne.', p.back ?? '', 'Drys med revet ost.')],
  }));

// 8. Risotto
each(['kylling', 'bacon', 'rejer', 'laks', 'skinke', 'chorizo'],
  ['champignon', 'ærter', 'squash', 'spinat', 'porrer', 'græskar', 'broccoli'], (p, v) => add({
    family: 'risotto', type: 'aftensmad', cuisine: 'italiensk', minutes: 40, title: `Risotto med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['ris', 300], ['løg', 100], ['hvidløg', 1], ['smør', 30], ['hårdost', 60]],
    pantry: 'olie 2 spsk., bouillon 2 terning',
    steps: ['Opløs bouillonterningerne i 1,2 liter kogende vand, og hold bouillonen varm.',
      join(p.prep, v.prep, 'Pil og hak løg og hvidløg.'),
      p.late ? '' : p.sear,
      join('Svits løg og hvidløg i resten af olien i en gryde i 3 min.', v.soft || (v.simmer ?? 0) >= 15 || v.id === 'broccoli' ? '' : `Tilsæt ${v.def}, og steg ${v.obj} i 3 min.`, 'Tilsæt risene, og rør i 1 min.'),
      join('Hæld en grydeske bouillon i ad gangen, og rør jævnligt. Tilsæt mere, når den er suget op. Det tager 18-20 min.',
        (v.simmer ?? 0) >= 15 ? `Kom ${v.def} i sammen med den første bouillon.` : v.id === 'broccoli' ? 'Kom broccolien i de sidste 5 min.' : ''),
      join(v.soft ?? '', p.id === 'laks' ? p.late.replace('saucen', 'risottoen') : p.late ?? ''),
      join('Tag gryden af varmen, og rør smør og ost i. Risottoen skal være cremet og lidt løs.', p.id === 'laks' ? '' : p.back ?? '', 'Smag til med salt og peber.')],
  }));

// 9. Ovnbagt med grønt og kartofler
const OVEN = {
  kyllingelår: { id: 'kyllingelår', amt: 1000, name: 'kyllingelår', min: 45, how: 'Læg kyllingelårene ovenpå med skindet opad, og drys med salt og paprika.', done: 'kødet slipper benet, og skindet er sprødt' },
  kylling: { id: 'kyllingebryst', amt: 600, name: 'kyllingebryst', min: 25, how: 'Læg kyllingebrysterne ovenpå, og drys med salt og paprika.', done: 'kyllingen er gennemstegt' },
  laks: { id: 'laks', amt: 600, name: 'laks', min: 15, how: 'Læg laksen ovenpå, og drys med salt.', done: 'laksen lige er gennembagt' },
  torsk: { id: 'torsk', amt: 600, name: 'torsk', min: 12, how: 'Læg torsken ovenpå, dryp med lidt olie, og drys med salt.', done: 'fisken er hvid hele vejen igennem' },
  medister: { id: 'medister', amt: 600, name: 'medister', min: 30, how: 'Læg medisterpølsen ovenpå, og prik den et par steder.', done: 'pølsen er gennemstegt' },
  pølser: { id: 'pølser', amt: 500, name: 'pølser', min: 20, how: 'Læg pølserne ovenpå.', done: 'pølserne er brune og gennemstegte' },
  koteletter: { id: 'koteletter', amt: 700, name: 'koteletter', min: 25, how: 'Læg koteletterne ovenpå, og drys med salt og paprika.', done: 'kødet er gennemstegt' },
  mørbrad: { id: 'mørbrad', amt: 600, name: 'svinemørbrad', min: 25, how: 'Læg den hele mørbrad ovenpå, og drys med salt og paprika.', done: 'kødet er gennemstegt og saftigt. Lad det hvile i 5 min., før det skæres i skiver' },
};
for (const p of Object.values(OVEN)) for (const v of ['gulerødder', 'pastinak', 'rødbeder', 'broccoli', 'blomkål', 'peberfrugt', 'squash', 'porrer'].map((k) => V[k])) {
  const total = Math.max(40, p.min);
  const vegStart = total - v.oven;
  const timeline = [];
  const vegStep = vegStart > 0 ? `Kom ${v.def} på pladen, når pladen har været i ovnen i ${vegStart} min.` : '';
  if (p.min >= total) timeline.push(join(p.how.replace('ovenpå', 'på pladen'), `Sæt pladen i ovnen, og bag i alt ${total} min., til ${p.done}.`), vegStep);
  else timeline.push('Sæt pladen i ovnen.', vegStep, join(`${p.how.replace('ovenpå', 'på pladen')}`.replace(/^Læg/, `Når pladen har været i ovnen i ${total - p.min} min., så læg`), `Bag videre i ${p.min} min., til ${p.done}.`));
  add({
    family: 'ovnret', type: 'aftensmad', cuisine: 'dansk', minutes: total + 15, title: `Ovnbagt ${p.name} med ${v.name} og kartofler`,
    items: [[p.id, p.amt], veg(v), ['kartofler', 800], ['løg', 100]],
    pantry: 'olie 3 spsk., timian 1 tsk., paprika 1 tsk.',
    steps: ['Tænd ovnen på 220 grader.',
      join('Skrub kartoflerne, og skær dem i både.', v.prep, 'Pil løget, og skær det i både.'),
      `Vend kartofler og løg med olie, timian og 1 tsk. salt på en bageplade med bagepapir.${vegStart > 0 ? '' : ` Vend ${v.def} med.`}`,
      ...timeline,
      'Smag til med salt og peber, og server direkte fra pladen.'],
  });
}

// 10. Supper med topping og brød
const SOUPS = [
  ['Broccolisuppe', [['broccoli', 600], ['kartofler', 200]], 'Skær broccolien i stykker, og skræl og skær kartoflerne i tern.', 15],
  ['Blomkålssuppe', [['blomkål', 1], ['kartofler', 200]], 'Del blomkålen i buketter, og skræl og skær kartoflerne i tern.', 15],
  ['Gulerodssuppe', [['gulerødder', 700], ['ingefær', 20]], 'Skræl gulerødderne, og skær dem i skiver. Riv ingefæren.', 20],
  ['Tomatsuppe', [['flåede', 800], ['tomatpuré', 70], ['gulerødder', 150]], 'Skræl guleroden, og riv den groft.', 20],
  ['Squashsuppe', [['squash', 2], ['kartofler', 200]], 'Skær squashen i stykker, og skræl og skær kartoflerne i tern.', 15],
  ['Sødkartoffelsuppe', [['sødkartofler', 700]], 'Skræl de søde kartofler, og skær dem i tern.', 18],
  ['Græskarsuppe', [['græskar', 1]], 'Skræl græskarret, fjern kernerne, og skær det i tern.', 20],
  ['Champignonsuppe', [['champignon', 500], ['kartofler', 200]], 'Skær champignonerne i skiver, og skræl og skær kartoflerne i tern.', 15],
  ['Porresuppe', [['porrer', 500], ['kartofler', 400]], 'Skær porrerne i ringe, og skyl dem. Skræl og skær kartoflerne i tern.', 20],
  ['Ærtesuppe', [['ærter', 600], ['kartofler', 200]], 'Skræl og skær kartoflerne i tern.', 12],
  ['Spinatsuppe', [['spinat', 400], ['kartofler', 300]], 'Skræl og skær kartoflerne i tern. Spinaten kommer i til sidst.', 15],
  ['Pastinaksuppe', [['pastinak', 600]], 'Skræl pastinakkerne, og skær dem i skiver.', 20],
];
const TOPS = [
  ['sprød bacon', ['bacon', 150], 'Skær bacon i strimler, steg det sprødt, og læg det på køkkenrulle.'],
  ['sprøde kikærter', ['kikærter', 400], 'Skyl kikærterne, dup dem tørre, og rist dem i 1 spsk. olie med paprika ved middel varme i 10 min., til de er sprøde.'],
  ['stegt chorizo', ['chorizo', 150], 'Skær chorizoen i små tern, og steg den sprød i 3-4 min.'],
  ['rejer', ['rejer', 250], 'Lad rejerne dryppe godt af.'],
  ['feta', ['feta', 150], 'Smuldr fetaen.'],
  ['kylling', ['kyllingebryst', 400], 'Skær kyllingen i små stykker, og steg den i 1 spsk. olie ved høj varme i 5-6 min., til den er gennemstegt.'],
];
for (const [name, base, prep, min] of SOUPS) for (const [top, item, topPrep] of TOPS) {
  add({
    family: 'suppe', type: 'aftensmad', cuisine: 'europæisk', minutes: min + 20, title: `${name} med ${top}`,
    items: [...base, item, ['løg', 150], ['hvidløg', 2], ['mælk', 200], ['brød', 300]],
    pantry: `olie 3 spsk., bouillon 2 terning${top === 'sprøde kikærter' ? ', paprika 1 tsk.' : ''}`,
    steps: [join('Pil og hak løg og hvidløg.', prep),
      `Svits løg og hvidløg i 1 spsk. olie i en gryde i 3 min. Tilsæt grøntsagerne, 8 dl vand og bouillonterningerne, og lad suppen koge under låg i ${min} min., til alt er mørt.`,
      topPrep,
      'Blend suppen glat, tilsæt mælken, og varm den op. Smag til med salt og peber.',
      `Server suppen med ${top} på toppen og brød ved siden af.`],
  });
}

// 11. Tortillas og 12. burrito bowl
const MEX_P = ['kylling', 'hakketokse', 'hakketkylling', 'svin', 'rejer', 'sortebønner', 'kalkun', 'halloumi'];
const MEX_V = ['peberfrugt', 'majs', 'avocado', 'spidskål', 'squash'];
const mexVeg = (v) => (v.raw && !v.wok && !v.soft ? v.raw : v.soft && !v.wok ? '' : v.prep);
const mexCook = (v) => (v.id === 'avocado' || v.id === 'spidskål' ? '' : v.soft ? v.soft : `Tilsæt ${v.def}, og steg ${v.obj} i ${v.wok} min.`);
each(MEX_P, MEX_V, (p, v) => {
  const meat = join(p.prep, p.sear ? p.sear.replace('og tag den op.', 'og krydr med spidskommen og paprika.').replace('og tag det op.', 'og krydr med spidskommen og paprika.').replace('og tag dem op.', 'og krydr med spidskommen og paprika.') : '');
  const fin = p.late ? p.late : '';
  const ending = p.sear && /krydr/.test(meat) ? '' : 'Krydr med spidskommen og paprika.';
  add({
    family: 'tortillas', type: 'aftensmad', cuisine: 'mexicansk', minutes: 30, title: `Tortillas med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['tortillas', 8], ['salsa', 200], ['cremefraiche', 150], ['salat', 1]],
    pantry: 'olie 2 spsk., spidskommen 1 tsk., paprika 2 tsk.',
    steps: [join(mexVeg(v), 'Snit salaten.'), meat, join('Varm resten af olien i panden.', mexCook(v), fin, ending),
      'Lun tortillas på en tør pande, så de bliver bløde.',
      'Fyld tortillas med salat, fyld og grønt, og top med salsa og cremefraiche.'],
  });
  add({
    family: 'burritobowl', type: 'aftensmad', cuisine: 'mexicansk', minutes: 35, title: `Burrito bowl med ${p.name} og ${v.name}`,
    items: [it(p), veg(v), ['ris', 300], ['salsa', 200], ['cremefraiche', 150], ['salat', 1], ['lime', 1]],
    pantry: 'olie 2 spsk., spidskommen 1 tsk., paprika 2 tsk.',
    steps: ['{ris} Vend saften fra limen i risene.', join(mexVeg(v), 'Snit salaten.'), meat, join('Varm resten af olien i panden.', mexCook(v), fin, ending),
      'Fordel ris i skåle med salat, fyld og grønt ovenpå, og top med salsa og cremefraiche.'],
  });
});

// 13. Salater med korn til frokost og madpakke
const BASES = [
  ['Bulgursalat', ['bulgur', 200], '{bulgur}', 'mellemøstlig'],
  ['Couscoussalat', ['couscous', 200], '{couscous}', 'mellemøstlig'],
  ['Pastasalat', ['pasta', 250], '{pasta} Skyl pastaen i koldt vand.', 'italiensk'],
  ['Rissalat', ['ris', 200], '{ris}', 'europæisk'],
];
for (const [name, base, cook, cuisine] of BASES) {
  each(['kylling', 'tun', 'laks', 'æg', 'feta', 'kikærter', 'skinke', 'rejer', 'halloumi', 'mozzarella'],
    ['agurk', 'peberfrugt', 'cherrytomater', 'spinat', 'broccoli', 'majs', 'ærter', 'avocado'], (p, v) => {
      // Ikke alle kombinationer giver mening: højst 6 slags grønt pr. protein, skiftende efter salattype
      const order = ['agurk', 'peberfrugt', 'cherrytomater', 'spinat', 'broccoli', 'majs', 'ærter', 'avocado'];
      const shift = (BASES.findIndex((b) => b[0] === name) * 2 + Object.keys(P).indexOf(Object.keys(P).find((k) => P[k] === p))) % order.length;
      const allowed = [...order.slice(shift), ...order.slice(0, shift)].slice(0, 5);
      if (!allowed.includes(v.id)) return;
      add({
        family: name, type: 'frokost', cuisine, minutes: 25, title: `${name} med ${p.name} og ${v.name}`,
        items: [[p.id, p.id === 'æg' ? 4 : Math.round(p.amt * 0.7)], veg(v), base, ['citron', 1], ['forårsløg', 1]],
        pantry: 'olie 3 spsk., sennep 1 tsk., honning 1 tsk.',
        steps: [cook, 'Bred det ud på et fad, så det køler hurtigt af.', p.salad, join(v.raw, 'Snit forårsløgene.'),
          'Pisk olie, saften fra citronen, sennep, honning og en knivspids salt sammen.',
          'Vend det hele i dressingen, og smag til med salt og peber. Salaten holder sig i køleskabet i 2 dage.'],
      });
    });
}

// 14. Sandwich og 15. wrap
each(['kylling', 'skinke', 'tun', 'æg', 'laks', 'rejer', 'mozzarella', 'kalkun'], ['avocado', 'agurk', 'tomater', 'peberfrugt', 'spinat'], (p, v) => add({
  family: 'sandwich', type: 'frokost', cuisine: 'amerikansk', minutes: 20, title: `Sandwich med ${p.name} og ${v.name}`,
  items: [it(p).map((x, i) => (i ? Math.round(x / 2) || 1 : x)), veg(v), ['brød', 400], ['mayonnaise', 60], ['salat', 1]],
  pantry: 'olie 1 spsk., sennep 1 tsk.',
  steps: [p.salad, join(v.raw, 'Skyl salaten.'), 'Rist brødet, hvis du kan lide det sprødt.',
    'Rør mayonnaisen med sennep, og smør den på brødet.',
    `Læg salat, ${p.name} og ${v.name} på halvdelen af skiverne, og læg de andre skiver ovenpå. Skær sandwichene over på skrå.`],
}));
each(['kylling', 'laks', 'tun', 'halloumi', 'kikærter', 'skinke', 'rejer', 'æg'], ['agurk', 'peberfrugt', 'avocado', 'spidskål', 'cherrytomater', 'majs'], (p, v) => add({
  family: 'wrap', type: 'frokost', cuisine: 'mellemøstlig', minutes: 20, title: `Wrap med ${p.name} og ${v.name}`,
  items: [it(p).map((x, i) => (i ? Math.round(x * 0.6) || 1 : x)), veg(v), ['tortillas', 4], ['hummus', 150], ['salat', 1]],
  pantry: 'olie 1 spsk.',
  steps: [p.salad, join(v.raw, 'Snit salaten.'), 'Smør hummus på tortillaerne.',
    `Fordel salat, ${p.name} og ${v.name} midt på hver tortilla.`,
    'Fold enderne ind, rul dem stramt sammen, og skær dem over på skrå.'],
}));

// 16. Omelet til frokost
const EGG_P = {
  skinke: ['skinke', 150, 'skinke', 'Skær skinken i strimler.'],
  bacon: ['bacon', 150, 'bacon', 'Skær bacon i strimler, og steg det sprødt på panden. Tag det op.'],
  feta: ['feta', 150, 'feta', 'Smuldr fetaen.'],
  chorizo: ['chorizo', 100, 'chorizo', 'Skær chorizoen i tern, og steg den i 2 min. Tag den op.'],
  ost: ['hårdost', 80, 'ost', 'Riv osten.'],
  hytteost: ['hytteost', 250, 'hytteost', ''],
};
const EGG_V = ['spinat', 'champignon', 'peberfrugt', 'porrer', 'cherrytomater', 'squash', 'broccoli'];
for (const [pn, [id, amt, label, prep]] of Object.entries(EGG_P)) for (const v of EGG_V.map((k) => V[k])) {
  add({
    family: 'omelet', type: 'frokost', cuisine: 'europæisk', minutes: 20, title: `Omelet med ${label} og ${v.name}`,
    items: [[id, amt], veg(v), ['æg', 8], ['mælk', 100], ['smør', 20], ['brød', 200]],
    pantry: '',
    steps: [join(prep, v.prep), 'Pisk æg, mælk, 0,5 tsk. salt og lidt peber sammen.',
      join('Smelt smørret på en stor pande ved middel varme.', v.soft ? v.soft : `Steg ${v.def} i ${Math.min(v.wok ?? 3, 4)} min.`),
      `Hæld æggene over, og fordel ${label} ovenpå. Læg låg på, og lad omeletten stivne ved svag varme i 8-10 min.`,
      'Skær omeletten i stykker, og server med brød.'],
  });
  if (pn === 'ost' || pn === 'hytteost') continue;
}

// 17. Tærte
each(['bacon', 'skinke', 'kylling', 'laks', 'chorizo'], ['porrer', 'broccoli', 'spinat', 'champignon', 'squash', 'peberfrugt', 'cherrytomater'], (p, v) => add({
  family: 'tærte', type: 'aftensmad', cuisine: 'europæisk', minutes: 75, title: `Tærte med ${p.name} og ${v.name}`,
  items: [[p.id, Math.round(p.amt * 0.6)], veg(v), ['smør', 100], ['æg', 4], ['mælk', 200], ['hårdost', 60], ['salat', 1]],
  pantry: 'mel 200 g, olie 1 spsk.',
  steps: ['Smuldr mel, smør og 0,5 tsk. salt sammen, og saml det til en dej med 1 æg. Tryk dejen ud i en tærteform, prik bunden, og stil den på køl i 15 min.',
    'Tænd ovnen på 200 grader, og forbag bunden i 12 min.',
    join(p.prep, v.prep, p.sear ? p.sear.replace('halvdelen af olien', 'olien') : '', v.soft ? '' : `Steg ${v.def} i ${v.wok ?? 3} min. på panden.`, v.soft ? 'Skyl spinaten, og lad den dryppe godt af.' : ''),
    'Pisk de 3 sidste æg med mælk, halvdelen af osten, 0,5 tsk. salt og peber.',
    `Fordel ${p.name} og ${v.name} i bunden, hæld æggemassen over, og drys med resten af osten.`,
    'Bag tærten i 30-35 min., til fyldet er stivnet og gyldent. Server med salat.'],
}));

// 18. Frittata
each(['chorizo', 'bacon', 'skinke', 'pølser', 'laks'], ['spinat', 'peberfrugt', 'squash', 'champignon', 'porrer', 'cherrytomater'], (p, v) => add({
  family: 'frittata', type: 'aftensmad', cuisine: 'italiensk', minutes: 40, title: `Frittata med ${p.name} og ${v.name}`,
  items: [[p.id, Math.round(p.amt * 0.7)], veg(v), ['æg', 10], ['kartofler', 500], ['hårdost', 50], ['salat', 1]],
  pantry: 'olie 2 spsk.',
  steps: ['Kog kartoflerne møre i 15 min., lad dem dampe af, og skær dem i skiver.',
    join(p.prep, v.prep),
    join(p.sear ? p.sear.replace('og tag den op.', 'i en ovnfast pande.').replace('og tag det op.', 'i en ovnfast pande.').replace('og tag dem op.', 'i en ovnfast pande.') : '', `Tilsæt kartofler${v.soft ? '' : ` og ${v.def}`}, og steg i 4 min.`, v.soft ?? ''),
    'Tænd ovnens grill. Pisk æggene med 1 tsk. salt og peber, og hæld dem i panden. Drys med osten.',
    'Lad frittataen stivne ved svag varme i 8 min., og sæt den under grillen i 4-5 min., til den er gylden.',
    'Skær den i stykker, og server med salat.'],
}));

// 19. Morgenmad
const TOPPINGS = [
  ['bær og honning', [['bær', 200]], 'honning 2 spsk.', 'Lun bærrene kort, eller tø dem op natten over. Fordel dem ovenpå, og dryp med honning.'],
  ['banan og peanutbutter', [['bananer', 2], ['peanutbutter', 60]], '', 'Skær bananerne i skiver. Læg dem ovenpå, og dryp med peanutbutter.'],
  ['æble og kanel', [['æbler', 2]], 'kanel 1 tsk., sukker 1 tsk.', 'Riv æblerne groft, og vend dem med kanel og sukker. Fordel dem ovenpå.'],
  ['banan og bær', [['bananer', 2], ['bær', 150]], '', 'Skær bananerne i skiver, og fordel dem ovenpå med bærrene.'],
  ['æble og peanutbutter', [['æbler', 2], ['peanutbutter', 60]], 'kanel 0,5 tsk.', 'Skær æblerne i tern. Læg dem ovenpå, dryp med peanutbutter, og drys med kanel.'],
  ['banan og kanel', [['bananer', 3]], 'kanel 1 tsk., honning 1 spsk.', 'Skær bananerne i skiver. Læg dem ovenpå, drys med kanel, og dryp med honning.'],
];
const BREAKFAST = [
  ['Havregrød', [['havregryn', 200], ['mælk', 800]], 10, ['Kom havregryn, mælk og en knivspids salt i en gryde.', 'Bring grøden i kog under omrøring, og lad den simre ved svag varme i 3-5 min., til den er tyk og cremet.', 'Fordel grøden i skåle.']],
  ['Overnight oats', [['havregryn', 200], ['skyr', 400], ['mælk', 400]], 5, ['Rør havregryn, skyr, mælk og en knivspids salt sammen.', 'Fordel blandingen i 4 glas eller bøtter med låg, og stil dem i køleskabet natten over.', 'Rør godt rundt om morgenen, og spæd med lidt mælk, hvis den er for tyk.']],
  ['Skyr', [['skyr', 800], ['granola', 120]], 5, ['Fordel skyren i skåle.', 'Drys med granola lige før servering, så den bliver ved med at være sprød.', 'Server straks.']],
  ['Yoghurt', [['yoghurt', 800], ['granola', 120]], 5, ['Fordel yoghurten i skåle.', 'Drys med granola lige før servering, så den bliver ved med at være sprød.', 'Server straks.']],
];
for (const [name, base, min, baseSteps] of BREAKFAST) for (const [top, items, pantry, step] of TOPPINGS) {
  add({
    family: name, type: 'morgenmad', cuisine: null, minutes: min, title: `${name} med ${top}`,
    items: [...base, ...items], pantry, steps: [...baseSteps.slice(0, 2), step, baseSteps[2]],
  });
}
const SCRAMBLE_P = [['bacon', ['bacon', 150], 'Skær bacon i strimler, og steg det sprødt. Tag det op.'], ['skinke', ['skinke', 150], 'Skær skinken i strimler.'],
  ['feta', ['feta', 100], 'Smuldr fetaen.'], ['hytteost', ['hytteost', 200], ''], ['ost', ['hårdost', 60], 'Riv osten.']];
for (const [label, item, prep] of SCRAMBLE_P) for (const v of ['spinat', 'champignon', 'cherrytomater', 'peberfrugt', 'avocado'].map((k) => V[k])) {
  add({
    family: 'røræg', type: 'morgenmad', cuisine: null, minutes: 15, title: `Røræg med ${label} og ${v.name}`,
    items: [item, [v.id, v.id === 'spinat' ? 100 : v.id === 'avocado' ? 2 : v.id === 'peberfrugt' ? 1 : 150], ['æg', 8], ['smør', 20], ['brød', 200]],
    pantry: '',
    steps: [join(prep, v.id === 'avocado' ? 'Skær avocadoerne i skiver.' : v.prep), 'Pisk æggene med en knivspids salt og lidt peber.',
      join('Smelt smørret på en pande ved svag varme.', v.id === 'avocado' ? '' : v.soft ? v.soft : `Steg ${v.def} i 2-3 min.`),
      `Hæld æggene på, og rør langsomt, til de er cremede og lige netop stivnede. Vend ${label} i.`,
      `Rist brødet, og server røræggene på brødet${v.id === 'avocado' ? ' med avocado ved siden af' : ''}.`],
  });
}

export const generated = out;
export const dinners = out.filter((r) => r.type === 'aftensmad').map((r) => r.line).join('\n');
export const lunches = out.filter((r) => r.type === 'frokost').map((r) => r.line).join('\n');
export const breakfasts = out.filter((r) => r.type === 'morgenmad').map((r) => r.line).join('\n');
export const guides = out.map((r) => r.guide);
export const FAMILY = new Map(out.map((r) => [r.title, r.family]));
export const GEN_CUISINE = new Map(out.filter((r) => r.cuisine).map((r) => [r.title, [r.cuisine]]));
