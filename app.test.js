process.env.BESKEDER = 'findes-ikke/beskeder.json';
process.env.VALGTE_BUTIKKER = 'findes-ikke.json'; // testene må ikke røre det rigtige valg
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dedupe, downloadMcp, isDue, leafletsOf, leafletStatus, missingStores, storeProgress, toOffer } from './etilbudsavis.js';
import { buyWindow, canFreeze, keeps, planTrips, swapTable } from './storage.js';
import { EASY } from './easy.js';
import { GUIDES } from './guides.js';
import { bargains, buildMessages, validEndpoint } from './notify.js';
import { cleanName, offerSize } from './vareinfo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { getOffers, isoDate } from './offers.js';
import { priceShopping } from './mealplan.js';
import { createFreePlan, HIGH_PROTEIN, listRecipes, parseAvoid, DIETS, matchOffers, scaleStep } from './freeplan.js';
import { recipes } from './recipes.js';
import { CUISINES, cuisinesByTitle } from './cuisines.js';
import { catalog } from './catalog.js';
import { app, datesFrom } from './server.js';

const listen = (handler) => new Promise((resolve) => {
  const s = http.createServer(handler).listen(0, '127.0.0.1', () => resolve(s));
});
const urlOf = (s) => `http://127.0.0.1:${s.address().port}`;

test('datoer går korrekt hen over årsskifte', () => {
  assert.deepEqual(datesFrom('2026-12-30', 4), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
});

test('kun valgte butikker og gyldige uger', async () => {
  const today = new Date(2026, 11, 23);
  const now = await getOffers({ storeIds: ['netto'], from: '2026-12-23', to: '2026-12-24', today });
  assert.ok(now.length && now.every((o) => o.storeId === 'netto' && o.validTo === '2026-12-27'));
  assert.deepEqual(await getOffers({ storeIds: ['netto'], from: '2027-02-01', to: '2027-02-02', today }), []);
});

test('tilbudspriser tages fra tilbuddet; ukendte id er anslåede', () => {
  const offers = [{ id: 'a', storeId: 'netto', name: 'Løg', size: '1 kg', price: 8 }];
  const { items, total } = priceShopping([
    { offerId: 'a', name: 'x', amount: 'x', packs: 2, estimatedPackPrice: 999 },
    { offerId: 'findes-ikke', name: 'Mælk', amount: '1 l', packs: 1, estimatedPackPrice: 12 },
  ], offers);
  assert.equal(total, 28);
  assert.equal(items[0].amount, '2 × 1 kg');
  assert.equal(items[1].storeId, null);
});

test('POST /api/plan med simuleret AI-tjeneste', async (t) => {
  let sent;
  let omitDays = false;
  const ai = await listen(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    sent = JSON.parse(raw);
    const input = JSON.parse(sent.messages[0].content);
    const text = JSON.stringify({
      days: omitDays ? [] : input.dates.map((date) => ({
        date,
        meals: input.meals.map((type) => ({ type, title: 'Testret', minutes: 30, ingredients: ['1 løg'], steps: ['Steg løget.'] })),
      })),
      shopping: [{ offerId: input.offers[0].id, name: 'x', amount: 'x', packs: 1, estimatedPackPrice: 0 }],
      pantry: ['salt'],
    });
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const usage = { input_tokens: 1, output_tokens: 1 };
    for (const e of [
      { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'test', content: [], stop_reason: null, stop_sequence: null, usage } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage },
      { type: 'message_stop' },
    ]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
  const web = await listen(app);
  t.after(() => { ai.close(); web.close(); });
  process.env.ANTHROPIC_BASE_URL = urlOf(ai);
  process.env.ANTHROPIC_API_KEY = 'test';

  const body = {
    storeIds: ['netto'], startDate: isoDate(new Date()), days: 2, people: 2,
    budget: 300, meals: ['aftensmad'], avoid: 'nødder', wishes: '', useAi: true,
  };
  const post = (extra) => fetch(`${urlOf(web)}/api/plan`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, ...extra }),
  });

  const ok = await post();
  const plan = await ok.json();
  assert.equal(ok.status, 200, JSON.stringify(plan));
  assert.equal(plan.days.length, 2);
  assert.equal(plan.total, 39);
  assert.equal(sent.model, 'claude-opus-5-5');
  assert.equal(sent.output_config.format.type, 'json_schema');
  assert.ok(JSON.parse(sent.messages[0].content).offers.every((o) => o.storeId === 'netto'));

  assert.equal((await post({ storeIds: [] })).status, 400);
  assert.equal((await post({ startDate: '2020-01-01' })).status, 400);
  assert.equal((await post({ startDate: '2099-01-01' })).status, 422);
  omitDays = true;
  assert.equal((await post()).status, 502);
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await post()).status, 503);
  const free = await post({ useAi: false });
  assert.equal(free.status, 200);
  assert.equal((await free.json()).days.length, 2);
  const list = await fetch(`${urlOf(web)}/api/recipes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(list.status, 200);
  assert.ok((await list.json()).length > 50);
});

const allStores = ['netto', 'rema', 'lidl', 'foetex', 'bilka', 'coop365', 'superbrugsen', 'meny', 'loevbjerg'];
const today = new Date(2026, 11, 21);
const dates = datesFrom('2026-12-24', 7);
const offers = await getOffers({ storeIds: allStores, from: dates[0], to: dates[6], today });
const free = (extra) => createFreePlan({
  dates, meals: ['aftensmad'], people: 4, budget: null, avoid: '', diets: [], maxMinutes: null, offers, ...extra,
});
const byTitle = new Map(recipes.map((r) => [r.title, r]));
const used = (plan) => plan.days.flatMap((d) => d.meals.map((m) => byTitle.get(m.title)));

test('samlingen er stor, unik og komplet', () => {
  const count = (type) => recipes.filter((r) => r.type === type).length;
  console.log('retter:', count('aftensmad'), count('frokost'), count('morgenmad'));
  assert.ok(count('aftensmad') >= 100);
  assert.equal(byTitle.size, recipes.length);
  for (const r of recipes) assert.ok(r.minutes > 0 && r.steps.length >= 2 && r.items.length >= 2, r.title);
  assert.ok(catalog.get('mel').tags.includes('gluten'));
});

test('alle eksempeltilbud genkendes som varer', () => {
  const matched = new Set([...matchOffers(offers).values()].flat().map((o) => o.offer.id));
  assert.deepEqual(offers.filter((o) => !matched.has(o.id)).map((o) => o.name), []);
});

test('kostvalg overholdes, også fra basisvarer', () => {
  for (const [diet, tags] of Object.entries(DIETS)) {
    const plan = free({ diets: [diet], meals: ['morgenmad', 'frokost', 'aftensmad'] });
    for (const r of used(plan)) assert.ok(!tags.some((t) => r.tags.has(t)), diet + ': ' + r.title);
  }
});

test('fritekst-fravalg virker, og ukendte ord afvises', () => {
  assert.ok(used(free({ avoid: 'champignon, tomater og ris' })).every((r) => !r.items.some((i) => ['champignon', 'flåede', 'tomater', 'cherrytomater', 'ris'].includes(i.item.id))));
  assert.ok(parseAvoid('ost').tags.has('ost'));
  assert.ok(parseAvoid('uden svinekød').tags.has('svin'));
  assert.throws(() => parseAvoid('koriander'), /kender ikke/);
});

test('plan uden gentagelser, med korrekt sum og kun gyldige tilbud', () => {
  for (let i = 0; i < 20; i++) {
    const plan = free({});
    const titles = plan.days.map((d) => d.meals[0].title);
    assert.equal(new Set(titles).size, 7);
    assert.equal(plan.total, plan.shopping.reduce((s, x) => s + x.price, 0));
    assert.ok(plan.shopping.some((x) => x.storeId));
  }
  const early = free({ dates: ['2026-12-24'] });
  assert.ok(early.shopping.every((x) => !x.validFrom || x.validFrom <= '2026-12-24'));
});

test('budget og tid påvirker planen, og mængder i teksten skaleres', () => {
  const plan = free({ budget: 350, people: 2 });
  assert.ok(plan.total <= 350, String(plan.total));
  assert.ok(used(free({ maxMinutes: 30 })).every((r) => r.minutes <= 30));
  assert.equal(scaleStep('Form 4 bøffer. Tilsæt 1,5 dl vand og 200 g mel. Bag ved 200 grader i 12-15 min.', 0.5),
    'Form 2 bøffer. Tilsæt 1 dl vand og 100 g mel. Bag ved 200 grader i 12-15 min.');
});

test('mange planer i træk giver stor variation', () => {
  let recent = [];
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const titles = free({ recent }).days.map((d) => d.meals[0].title);
    titles.forEach((t) => seen.add(t));
    recent = [...titles, ...recent].slice(0, 60);
  }
  console.log('forskellige retter på 12 uger (84 middage):', seen.size);
  assert.ok(seen.size >= 65, String(seen.size));
});

test('retlisten er sorteret efter tilbud og følger fravalg', () => {
  const list = listRecipes({ dates, meals: ['aftensmad'], people: 4, avoid: '', diets: ['vegetarisk'], maxMinutes: 45, offers });
  assert.ok(list.length > 10 && list.every((r) => r.minutes <= 45 && !byTitle.get(r.title).tags.has('svin')));
  assert.ok(list.every((r, i) => !i || list[i - 1].offerShare >= r.offerShare));
  const half = listRecipes({ dates, meals: ['aftensmad'], people: 4, avoid: '', diets: [], maxMinutes: null, offers });
  console.log('retter i alt / mindst halvdelen på tilbud:', half.length, half.filter((r) => r.offerShare >= 0.5).length);
});

test('valgte retter kommer med, og en stor portion giver rester og større indkøb', () => {
  const pick = { title: 'Chili con carne', days: 3 };
  const plan = free({ picks: [pick, { title: 'Linsebolognese', days: 1 }] });
  const meals = plan.days.map((d) => d.meals[0]);
  const start = meals.findIndex((m) => m.title === pick.title);
  assert.equal(meals[start].portionDays, 3);
  assert.ok(meals[start].ingredients.includes('1500 g hakket oksekød'), meals[start].ingredients.join());
  assert.deepEqual(meals.slice(start + 1, start + 3).map((m) => [m.title, m.leftover]), [[pick.title, true], [pick.title, true]]);
  assert.equal(meals.filter((m) => m.title === 'Linsebolognese').length, 1);
  assert.equal(meals.length, 7);
  const alone = free({ picks: [pick], fill: false });
  assert.equal(alone.days.filter((d) => d.meals.length).length, 3);
  assert.equal(alone.shopping.find((s) => /oksekød/i.test(s.name)).amount, '3 × 500 g');
  const week = free({ picks: [{ ...pick, days: 7 }] });
  assert.deepEqual(week.days.map((d) => Boolean(d.meals[0].frozen)), [false, false, false, true, true, true, true]);
});

test('en ret til flere dage laves så få gange, som retten tillader', () => {
  const cooks = (title, days) => {
    const plan = free({ dates: dates.slice(0, days), people: 2, picks: [{ title, days }], fill: false });
    return plan.days.map((d) => (d.meals[0].leftover ? (d.meals[0].frozen ? 'F' : 'R') : 'L')).join('');
  };
  assert.equal(cooks('Chili con carne', 5), 'LRRFF'); // laves én gang, og de sidste dage fryses
  assert.equal(cooks('Burger med ovnkartofler', 3), 'LLL'); // skal laves frisk hver dag
  assert.equal(cooks('Wok med kylling og broccoli', 4).replace(/R/g, '').length, 2); // holder 3 dage og kan ikke fryses
  const meal = free({ dates: dates.slice(0, 4), people: 2, picks: [{ title: 'Wok med kylling og broccoli', days: 4 }], fill: false }).days[0].meals[0];
  assert.equal(meal.portionDays, 2);
  assert.equal(listRecipes({ dates, meals: ['aftensmad'], people: 2, avoid: '', diets: [], maxMinutes: null, offers }).find((r) => r.title === 'Chili con carne').keeps.freeze, true);
});

test('vegetarisk og økologisk kan vælges', () => {
  const input = { dates, meals: ['aftensmad'], people: 2, avoid: '', diets: ['vegetarisk'], maxMinutes: null, offers };
  const veg = listRecipes(input);
  assert.ok(veg.length > 50 && veg.every((r) => !['okse', 'svin', 'fjerkræ', 'fisk', 'skaldyr'].some((t) => byTitle.get(r.title).tags.has(t))));
  const extra = [{ id: 'øko1', storeId: 'netto', name: 'Økologiske gulerødder', size: '1 kg', price: 12, validFrom: dates[0], validTo: dates[6] }];
  const eco = listRecipes({ ...input, diets: [], organic: true, offers: [...offers, ...extra] });
  assert.ok(eco.every((r) => r.offers.every((o) => /øko/i.test(o.name))));
  assert.ok(eco.some((r) => r.offers.length));
  const plan = free({ organic: true, offers: [...offers, ...extra] });
  assert.ok(plan.shopping.every((s) => (s.validTo ? /øko/i.test(s.name) : s.organic)), 'alle varer er økologiske eller markeret');
});

test('umulige valg afvises med forklaring', () => {
  const chili = { title: 'Chili con carne', days: 1 };
  assert.throws(() => free({ picks: [{ ...chili, days: 7 }, { title: 'Linsebolognese', days: 1 }] }), /8 dage/);
  assert.throws(() => free({ picks: [chili], diets: ['vegetarisk'] }), /passer ikke/);
  assert.throws(() => free({ picks: [chili], meals: ['frokost'] }), /ikke er valgt/);
  assert.throws(() => free({ picks: [{ title: 'Findes ikke', days: 1 }] }), /findes ikke/);
});

test('størrelser og navne fra rigtige tilbudsaviser tolkes', () => {
  assert.deepEqual(offerSize({ rawName: 'Hakket oksekød 400-500 g', price: '40' }), { amount: 400, unit: 'g' });
  assert.deepEqual(offerSize({ rawName: 'Kyllingebrystfilet', price: '45.00', unitPrice: '90.00', unitPriceUnit: 'kg' }), { amount: 500, unit: 'g' });
  assert.deepEqual(offerSize({ rawName: 'Mørbrad 1/2 KG', price: '200' }), { amount: 500, unit: 'g' });
  assert.equal(offerSize({ rawName: 'Agurk', price: '8', unitPrice: null, unitCount: 1 }), null);
  const ids = (name) => [...matchOffers([{ id: 'x', name, size: '500 g', price: 10 }]).keys()];
  assert.deepEqual(ids('Salling hakket oksekød 8-12%'), ['hakketokse']);
  assert.deepEqual(ids('Gulerødder, løg eller porrer'), ['gulerødder', 'løg', 'porrer']);
  assert.deepEqual(ids('Spidskål'), ['spidskål']);
  assert.equal(cleanName('HK. GRISEKØD 8-12%'), 'Hakket grisekød 8-12%');
  assert.equal(cleanName('Tulip bacon 300 g. Skiver eller tern. Pr. kg 66,67'), 'Tulip bacon 300 g');
  assert.deepEqual(ids('Hakket grise/kalvekød 1,3 kg'), ['kalvflæsk']);
  assert.deepEqual(ids('Hakket okse- eller grise/kalvekød'), ['hakketokse']);
  assert.deepEqual(ids('Mørbrad af dansk gris'), ['mørbrad']);
  assert.deepEqual(ids('Danske aspargeskartofler'), ['kartofler']);
  assert.deepEqual(ids('Softkerne- eller græskar-solsikke rugbrød'), ['rugbrød']);
  assert.equal(cleanName('Coop  smør   eller smørbar*'), 'Coop smør eller smørbar');
  assert.equal(cleanName('Creme fraiche el. fraiche, madlavningsfløde el. Puck hvid ost'), 'Creme fraiche el. fraiche, madlavningsfløde el. Puck hvid ost');
  assert.equal(cleanName('Kyllingebryst evt. inderfilet. Max 6 pr. kunde'), 'Kyllingebryst evt. inderfilet');
  assert.deepEqual(ids('Danske rødløg'), ['løg']);
  assert.deepEqual(ids('Solsikkerugbrød'), ['rugbrød']);
  for (const name of ['Squash Sodavand', 'Sardiner i olivenolie', 'Tortillas med oksekød', 'Butterdej med 20% smør', 'Kyllingepølser med lime', 'Oksemørbrad', 'Irma fyldt pasta', 'Mørbrad af dansk kalv', 'Økologiske survarer rødbeder', 'Bøf af mørbrad', 'Pastasauce med tomat', 'Hakket hvidkål', 'Smørcroissanter', 'Broccoli Mix', 'Kims chips eller franske kartofler', 'Colgate tandpasta', 'Mælkechokolade', 'Kartoffelchips', 'Løgringe', 'Marineret kyllingebryst', 'Grisehaler', 'Tomatsuppe', 'Røget laksefilet', 'Hundefoder med hakket oksekød']) {
    assert.deepEqual(ids(name), [], name);
  }
});

const webOffer = (name, price, extra = {}) => ({
  publicId: name, name, description: '', price, unitPrice: price, baseUnit: 'piece', business: { name: 'Netto', countryCode: 'DK' },
  validFrom: new Date(Date.now() - 2 * 864e5).toISOString(), validUntil: new Date(Date.now() + 4 * 864e5).toISOString(), ...extra,
});
test('eTilbudsavis: størrelser og datoer tolkes', () => {
  const o = toOffer(webOffer('Netto hakket oksekød 4-7%', 39, { unitPrice: 111.42857, baseUnit: 'kilogram', validFrom: '2026-12-18T23:00:00+0000', validUntil: '2026-12-23T22:59:59+0000' }));
  assert.deepEqual([o.size, o.validFrom, o.validTo], ['350 g', '2026-12-19', '2026-12-23']);
  assert.equal(toOffer(webOffer('Æg', 20, { description: 'Max. 6 stk. pr. kunde pr. dag\n10 stk.' })).size, '10 stk.');
  assert.equal(toOffer(webOffer('Kun medlem', null, { membershipPrice: 5 })).note, 'kun medlemmer');
  assert.equal(toOffer(webOffer('Kasse', null, { fromPrice: 29 })).note, 'fra');
  assert.equal(matchOffers([toOffer(webOffer('Danske kartofler', null, { fromPrice: 5, unitPrice: 2, baseUnit: 'kilogram' }))]).size, 0);
  assert.equal(toOffer(webOffer('Grænsevare', 5, { business: { name: 'Fleggaard', countryCode: 'DK' } })), null);
});

test('eTilbudsavis hentes i baggrunden og stopper ved afvisning', async (t) => {
  let calls = 0;
  const mcp = await listen((req, res) => { calls++; res.statusCode = 429; res.end(); });
  const web = await listen(app);
  const cache = path.join(os.tmpdir(), `eta-test-${process.pid}.json`);
  Object.assign(process.env, { ETILBUDSAVIS: '1', ETILBUDSAVIS_MCP: urlOf(mcp) + '/mcp', ETILBUDSAVIS_CACHE: cache });
  t.after(() => { mcp.close(); web.close(); fs.rmSync(cache, { force: true }); delete process.env.ETILBUDSAVIS; delete process.env.ETILBUDSAVIS_MCP; });
  const stores = () => fetch(`${urlOf(web)}/api/stores`).then((r) => r.json());
  const until = async (ok) => { let s; for (let i = 0; i < 100 && !ok(s = await stores()); i++) await new Promise((r) => setTimeout(r, 30)); return s; };
  assert.equal((await stores()).loading, true);
  assert.match((await until((s) => !s.loading)).warning, /kunne ikke hentes/);
  assert.equal(calls, 1); // stopper ved første afvisning og prøver ikke igen med det samme
  await stores();
  assert.equal(calls, 1);
});
test("hele aviser hentes gennem eTilbudsavis' forbindelse", async (t) => {
  const calls = [];
  const offer = (id, name, price, extra = {}) => ({ id, name, description: '', price, unitPrice: null, baseUnit: null, validFrom: '2026-12-18T23:00:00+0000', validUntil: '2026-12-23T22:59:59+0000', source: 'publication', publicationId: 'uge52', business: { id: '9ba51', name: 'Netto' }, ...extra });
  const offers = [
    ...Array.from({ length: 130 }, (_, i) => offer('o' + i, 'Vare ' + i, 10)),
    offer('hakket', 'Hakket oksekød 8-12%', 35, { unitPrice: 70, baseUnit: 'kilogram' }),
    offer('produkt', 'Ikke på tilbud', 20, { source: 'business_product' }),
  ];
  const mcp = await listen((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const msg = JSON.parse(body);
      if (!msg.id) { res.statusCode = 202; return res.end(); }
      const reply = (result) => res.end('event: message\ndata: ' + JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\n\n');
      if (msg.method === 'initialize') { res.setHeader('mcp-session-id', 'abc'); return reply({ serverInfo: { name: 'test' } }); }
      assert.equal(req.headers['mcp-session-id'], 'abc');
      const { name, arguments: args } = msg.params;
      calls.push(name);
      assert.equal(args.near, 'Aarhus');
      if (name === 'publications_list') {
        return reply({ structuredContent: { categories: [{ businesses: [
          { name: 'Netto', publications: [{ id: 'uge52', label: 'Netto AU 52', validFrom: '2026-12-18T23:00:00.000Z', validUntil: '2026-12-23T22:59:59.000Z' }, { id: 'kat', label: 'Julekatalog', validFrom: '2026-11-01T23:00:00.000Z', validUntil: '2026-12-31T22:59:59.000Z' }, { id: 'vin', label: 'Vin til nytår', validFrom: '2026-12-18T23:00:00.000Z', validUntil: '2026-12-31T22:59:59.000Z' }] },
          { name: 'Ukendt butik', publications: [] },
        ] }] } });
      }
      assert.deepEqual(args.publicationIds, ['uge52']);
      return reply({ content: [{ type: 'text', text: JSON.stringify({ queries: [{ query: null, offers: offers.slice(args.offset, args.offset + args.limit) }] }) }] });
    });
  });
  process.env.ETILBUDSAVIS_MCP = urlOf(mcp) + '/mcp';
  t.after(() => { mcp.close(); delete process.env.ETILBUDSAVIS_MCP; });
  let saved = null;
  await downloadMcp(null, async (d) => { saved = d; }, () => ['netto', 'rema']);
  assert.deepEqual(calls, ['publications_list', 'offers_search', 'offers_search']); // 132 varer i to hug
  const netto = saved.offers.filter((o) => o.storeId === 'netto');
  assert.equal(netto.length, 131); // varer fra butikkens faste sortiment tæller ikke
  assert.deepEqual(netto.find((o) => o.id === 'hakket').qty, { amount: 500, unit: 'g' });
  assert.deepEqual(saved.leaflets.netto, [{ from: '2026-12-19', to: '2026-12-23' }]);
  assert.equal(saved.source, 'mcp');
  assert.equal(saved.scanned.netto, 'kat,uge52,vin');
  assert.deepEqual(saved.current.netto.food, ['uge52']); // katalog over 45 dage og vinavis springes over
  assert.deepEqual(saved.current.rema, { all: [], weekly: [], food: [] }); // Rema har ingen avis i nærheden
  // Næste gang hentes intet, før der kommer nye aviser
  calls.length = 0;
  await downloadMcp({ ...saved, updatedAt: new Date().toISOString() }, async (d) => { saved = d; }, () => ['netto']);
  assert.deepEqual(calls, []);
});

test('avisernes start og slut findes, og kataloger sorteres fra', () => {
  const pub = (label, validFrom, validUntil) => ({ label, validFrom, validUntil });
  const leaflets = leafletsOf([
    pub('Netto AU 52', '2026-12-18T23:00:00.000Z', '2026-12-23T23:00:00.000Z'),
    pub('Netto AU 53', '2026-12-26T23:00:00.000Z', '2027-01-01T23:00:00.000Z'),
    pub('Netto Nonfood uge 52', '2026-12-21T23:00:00.000Z', '2026-12-28T23:00:00.000Z'),
    pub('Fast lav pris', '2026-09-29T22:00:00.000Z', '2026-12-31T23:00:00.000Z'),
  ]);
  assert.deepEqual(leaflets, [{ from: '2026-12-19', to: '2026-12-23' }, { from: '2026-12-27', to: '2027-01-01' }]);
  assert.deepEqual(leafletStatus(leaflets, '2026-12-21'), { from: '2026-12-19', to: '2026-12-23', next: '2026-12-27' });
  assert.deepEqual(leafletStatus(leaflets, '2026-12-25'), { from: null, to: null, next: '2026-12-27' });
});

test('varer genkendes i tilbudsnavne med forkortelser og ekstra ord', () => {
  const ids = (name, size = '500 g') => [...matchOffers([{ id: 'x', storeId: 'netto', name, size, price: 10 }]).keys()].sort();
  assert.deepEqual(ids('REMA 1000 Hel dansk kylling', '1,4 kg'), ['helkylling']);
  assert.deepEqual(ids('Løgismose økologisk fraiche 9% eller creme fraiche'), ['cremefraiche']);
  assert.deepEqual(ids('Creme fraiche el. madlavningsfløde el. Puck hvid ost'), ['cremefraiche', 'fløde']);
  assert.deepEqual(ids('Irma pistacie creme'), []);
});

test('samme vare fra to udgaver af en avis vises én gang', () => {
  const o = (id, qty) => [id, { id, storeId: 'superbrugsen', name: 'Coop ovnklar flæskesteg', price: 8.95, validFrom: '2026-12-18', validTo: '2026-12-24', qty }];
  const offers = new Map([o('a', null), o('b', { amount: 500, unit: 'g' }), o('c', null), ['d', { id: 'd', storeId: 'netto', name: 'Coop ovnklar flæskesteg', price: 8.95, validFrom: '2026-12-18', validTo: '2026-12-24' }]]);
  assert.deepEqual([...dedupe(offers, 'superbrugsen').keys()].sort(), ['b', 'd']);
});

test('aviserne slås op hver morgen og hver 3. time', () => {
  const at = (d, h) => new Date(2026, 11, d, h);
  assert.equal(isDue(at(22, 7), at(22, 8)), false);
  assert.equal(isDue(at(22, 8), at(22, 9)), true);
  assert.equal(isDue(at(22, 9), at(22, 11)), false);
  assert.equal(isDue(at(22, 9), at(22, 12)), true);
  assert.equal(isDue(at(19, 12), at(22, 7)), true);
});

test('protein beregnes, og proteinrige planer overholder grænsen', () => {
  for (const i of catalog.values()) assert.ok(Number.isFinite(i.protein), i.id);
  const all = Object.fromEntries(Object.keys(HIGH_PROTEIN).map((t) => [t, recipes.filter((r) => r.type === t && r.protein >= HIGH_PROTEIN[t]).length]));
  console.log('proteinrige retter:', JSON.stringify(all));
  console.log('mest:', [...recipes].sort((a, b) => b.protein - a.protein).slice(0, 8).map((r) => r.title + ' ' + r.protein).join(', '));
  assert.equal(byTitle.get('Linsefrikadeller med ovnkartofler').protein > 20, true);
  const plan = free({ highProtein: true, meals: ['morgenmad', 'frokost', 'aftensmad'] });
  for (const m of plan.days.flatMap((d) => d.meals)) assert.ok(m.protein >= HIGH_PROTEIN[m.type], m.title);
  // Et eget valg med lidt protein er stadig tilladt
  assert.ok(free({ highProtein: true, picks: [{ title: 'Risengrød', days: 1 }] }).days.some((d) => d.meals[0].title === 'Risengrød'));
});

test('alle retter har et køkken, og planer holder sig til de valgte', () => {
  for (const title of cuisinesByTitle.keys()) assert.ok(byTitle.has(title), 'ukendt ret: ' + title);
  for (const r of recipes) assert.equal(r.cuisines.length > 0, r.type !== 'morgenmad', r.title);
  const counts = Object.keys(CUISINES).map((c) => [c, ...['aftensmad', 'frokost'].map((t) => recipes.filter((r) => r.type === t && r.cuisines.includes(c)).length)]);
  console.log('køkkener:', counts.map((c) => c.join(' ')).join(', '));
  for (const [c, dinners, lunches] of counts) {
    assert.ok(dinners >= 7 && lunches >= 3, c);
    const plan = free({ cuisines: [c], meals: ['morgenmad', 'frokost', 'aftensmad'] });
    for (const m of plan.days.flatMap((d) => d.meals)) assert.ok(m.type === 'morgenmad' || m.cuisines.includes(c), c + ': ' + m.title);
  }
  // Et eget valg fra et andet køkken er stadig tilladt
  assert.ok(free({ cuisines: ['asiatisk'], picks: [{ title: 'Risengrød', days: 1 }] }).days.some((d) => d.meals[0].title === 'Risengrød'));
});

test('dåsegrønt tæller ikke som frisk, og cremefraiche i gram genkendes', () => {
  const ids = (name, size) => [...matchOffers([{ id: 'x', name, size, price: 1 }]).keys()].sort();
  assert.deepEqual(ids('Bonduelle majs alm. eller økologiske, kikærter eller ærter og gulerødder', '300 g'), ['kikærter', 'majs']);
  assert.deepEqual(ids('Gulerødder', '1 kg'), ['gulerødder']);
  assert.ok(ids('Cremefraiche eller fraiche, madlavningsfløde eller Puck hvid ost', '200 g').includes('cremefraiche'));
});

test('kun valgte butikker med nye aviser gennemgås', () => {
  const data = { current: { netto: { all: ['a'] }, bilka: { all: ['b', 'c'] }, spar: { all: ['d'] }, loevbjerg: { all: [] } }, scanned: { netto: 'a', bilka: 'gammel' } };
  assert.deepEqual(missingStores(data, ['netto', 'bilka', 'loevbjerg']), ['bilka']);
  assert.deepEqual(missingStores(data, ['netto']), []);
  assert.deepEqual(missingStores(data, null), []);
});

test('hver butik viser, om den venter, scannes eller er klar', () => {
  const data = {
    current: { netto: { all: ['a'] }, bilka: { all: ['b'] }, spar: { all: ['d'] }, loevbjerg: { all: [] } },
    scanned: { netto: 'a' }, scannedAt: { netto: '2026-12-21T18:00:00.000Z' },
  };
  const selected = ['netto', 'bilka', 'spar', 'loevbjerg'];
  const s = storeProgress(data, selected, { active: { storeId: 'spar', done: 1, total: 2, found: 40 } });
  assert.deepEqual(s.netto, { state: 'klar', at: '2026-12-21T18:00:00.000Z' });
  assert.deepEqual([s.spar.state, s.spar.percent, s.spar.found], ['i gang', 50, 40]);
  assert.equal(s.bilka.state, 'venter');
  assert.ok(s.bilka.minutes > s.spar.minutes);
  assert.equal(s.loevbjerg.state, 'ingen avis');
  assert.equal(storeProgress(data, selected, { failed: true }).bilka.state, 'fejl');
  assert.equal(storeProgress(null, ['netto']).netto.state, 'venter');
  assert.equal(storeProgress(data, ['netto']).bilka, undefined);
});

test('beskeder om nye aviser og halve priser sendes én gang', () => {
  const today = '2026-12-26';
  const offer = (id, storeId, name, size, price, extra) => ({ id, storeId, name, size, price, validFrom: today, validTo: '2027-01-01', ...extra });
  const offers = [
    offer('a', 'netto', 'Arla piskefløde', '500 ml', 3.95), offer('b', 'rema', 'Arla piskefløde', '500 ml', 5),
    offer('c', 'netto', 'Danske kartofler', '2 kg', 18), offer('d', 'netto', 'Støvsuger', '', 500, { saved: 600 }),
    offer('e', 'bilka', 'Lurpak smør', '200 g', 5), offer('f', 'netto', 'Løg', '1 kg', 0.5),
  ];
  assert.deepEqual(bargains(offers).map((d) => d.offer.id), ['a', 'e', 'd']); // billigste pr. vare, ingen fejllæsning
  const stores = [
    { id: 'netto', name: 'Netto', leaflet: { from: today, to: '2027-01-01', next: null } },
    { id: 'rema', name: 'REMA 1000', leaflet: { from: '2026-12-20', to: '2026-12-26', next: '2026-12-27' } },
  ];
  const first = buildMessages({ stores, offers, sent: {}, today });
  assert.deepEqual(first.map((m) => m.title), ['Ny tilbudsavis i dag: Netto', 'Ny tilbudsavis søndag 27. december', '2 ekstraordinært gode tilbud']);
  assert.match(first[2].body, /3,95 kr\. i Netto \(ca\. 80 % under normalt\)/);
  const sent = Object.fromEntries(first.flatMap((m) => m.keys).map((k) => [k, today]));
  assert.deepEqual(buildMessages({ stores, offers, sent, today }), []);
  assert.equal(validEndpoint('https://web.push.apple.com/abc'), true);
  assert.equal(validEndpoint('https://192.168.1.1/'), false);
  assert.equal(validEndpoint('https://web.push.apple.com.ond.dk/'), false);
});

test('én indkøbsdag: alt købes første dag, og retter med friske varer kommer tidligt', () => {
  const salad = catalog.get('salat');
  assert.deepEqual(buyWindow(salad, ['2026-12-28'], '2026-12-21', null, 'one'), { from: '2026-12-21', to: '2026-12-21', freeze: false, stale: true });
  assert.equal(buyWindow(salad, ['2026-12-22'], '2026-12-21', { validFrom: '2026-12-22', validTo: '2026-12-28' }, 'one'), null);
  assert.equal(buyWindow(catalog.get('laks'), ['2026-12-25'], '2026-12-21', null, 'one').freeze, true);
  let stale = 0;
  for (let n = 0; n < 20; n++) {
    const plan = free({ meals: ['morgenmad', 'frokost', 'aftensmad'], trips: 'one' });
    for (const s of plan.shopping) {
      assert.equal(s.buyOn, dates[0], s.name);
      if (s.validTo) assert.ok(s.validFrom <= dates[0] && dates[0] <= s.validTo, s.name);
      stale += s.stale ? 1 : 0;
    }
  }
  assert.ok(stale <= 20, 'for mange varer, der ikke holder: ' + stale);
});

test('varer købes, så de er holdbare, og med færrest mulige indkøb', () => {
  const beef = catalog.get('hakketokse');
  const salad = catalog.get('salat');
  const start = '2026-12-21';
  assert.deepEqual(buyWindow(beef, ['2026-12-25'], start), { from: '2026-12-24', to: '2026-12-25', freeze: false });
  assert.deepEqual(buyWindow(beef, ['2026-12-25'], start, { validFrom: '2026-12-19', validTo: '2026-12-23' }), { from: '2026-12-21', to: '2026-12-23', freeze: true });
  assert.equal(buyWindow(salad, ['2026-12-27'], start, { validFrom: '2026-12-19', validTo: '2026-12-22' }), null);
  assert.equal(buyWindow(beef, ['2026-12-25'], start, null, true).freeze, true);
  const e = (id, from, to, storeId = null) => ({ item: catalog.get(id), window: { from, to, freeze: false }, storeId });
  const list = [e('ris', start, '2026-12-25'), e('hakketokse', start, start, 'netto'), e('laks', '2026-12-24', '2026-12-25', 'netto')];
  const days = planTrips(list);
  assert.deepEqual(new Set(days.values()), new Set([start, '2026-12-25']));
  for (const x of list) assert.ok(days.get(x) >= x.window.from && days.get(x) <= x.window.to);

  for (let n = 0; n < 40; n++) {
    const plan = free({ meals: ['frokost', 'aftensmad'], fewTrips: n % 2 === 1 });
    for (const s of plan.shopping) {
      const item = catalog.get(s.itemId);
      for (const a of s.alternatives) for (const use of s.uses) {
        const age = (Date.parse(use) - Date.parse(s.buyOn)) / 864e5;
        const other = catalog.get(a.itemId);
        assert.ok(age <= keeps(other) || (canFreeze(other) && a.freezeFor.includes(use)), a.name + ' er ' + age + ' dage gammel');
      }
      assert.ok(s.buyOn <= s.uses[0], s.name);
      if (s.validTo) assert.ok(s.buyOn >= s.validFrom && s.buyOn <= s.validTo, s.name);
      for (const use of s.uses) {
        const age = (Date.parse(use) - Date.parse(s.buyOn)) / 864e5;
        assert.ok(age <= keeps(item) || (canFreeze(item) && s.freezeFor.includes(use)), s.name + ' er ' + age + ' dage gammel');
      }
      for (const date of s.freezeFor) assert.ok(plan.days.find((d) => d.date === date).meals.some((m) => m.thaw?.includes(item.name)));
    }
    assert.equal(plan.total, Math.round(plan.shopping.reduce((s, i) => s + i.price, 0)));
  }
});

test('alternativer findes og respekterer allergier', () => {
  for (const [id, list] of Object.entries(swapTable)) {
    assert.ok(catalog.has(id), id);
    for (const s of list) assert.ok(s.item && s.factor > 0, id);
  }
  for (let n = 0; n < 20; n++) {
    const plan = free({ diets: ['vegetarisk', 'gluten'] });
    for (const a of plan.shopping.flatMap((s) => s.alternatives)) {
      const tags = catalog.get(a.itemId).tags;
      assert.ok(!['okse', 'svin', 'fjerkræ', 'fisk', 'skaldyr', 'gluten'].some((t) => tags.includes(t)), a.name);
    }
  }
  const offers = [
    { id: 'a', storeId: 'netto', name: 'Hakket oksekød', size: '500 g', price: 25 },
    { id: 'b', storeId: 'netto', name: 'Hakket grisekød', size: '500 g', price: 20 },
    { id: 'c', storeId: 'rema', name: 'Hakket oksekød', size: '500 g', price: 30 },
  ].map((o) => ({ ...o, validFrom: '2026-12-19', validTo: '2026-12-27' }));
  const plan = free({ dates: ['2026-12-21'], people: 4, meals: ['aftensmad'], picks: [{ title: 'Spaghetti med kødsauce', days: 1 }], offers });
  const beef = plan.shopping.find((s) => s.itemId === 'hakketokse');
  assert.equal(beef.name, 'Hakket oksekød');
  assert.deepEqual(beef.alternatives.slice(0, 3).map((a) => [a.itemId, a.storeId]), [['hakketsvin', 'netto'], ['hakketokse', null], ['hakketokse', 'rema']]);
  assert.equal(beef.alternatives[0].tip, 'Steg kødet helt igennem.');
});

test('meget let laver én ret og fryser resten', () => {
  for (const [title, fresh] of EASY) {
    const r = byTitle.get(title);
    assert.ok(r && r.type === 'aftensmad' && r.minutes <= 50, title);
    for (const id of fresh) assert.ok(r.items.some((i) => i.item.id === id), title + ': ' + id);
  }
  const seen = new Set();
  for (let n = 0; n < 30; n++) {
    const plan = free({ dates: dates.slice(0, 5), people: 2, easy: true, meals: ['frokost'], recent: [...seen].slice(-10) });
    const [first, ...rest] = plan.days.map((d) => d.meals[0]);
    assert.ok(EASY.has(first.title));
    assert.deepEqual([first.portions, first.freeze], [10, 6]);
    assert.deepEqual(rest.map((m) => [m.title === first.title && m.leftover, m.frozen]), [[true, false], [true, true], [true, true], [true, true]]);
    for (const s of plan.shopping) assert.deepEqual(s.uses, [dates[0]]);
    seen.add(first.title);
  }
  assert.ok(seen.size >= 10, 'for lidt variation: ' + seen.size);
  assert.ok(EASY.has(free({ easy: true, diets: ['vegetarisk', 'gluten', 'mælk'] }).days[0].meals[0].title));
});

test('man kan selv vælge den meget lette ret', () => {
  const input = { dates: dates.slice(0, 5), people: 2, meals: ['frokost'], avoid: '', diets: [], maxMinutes: null, offers, easy: true };
  const list = listRecipes(input);
  assert.equal(list.length, EASY.size);
  for (const { title, price } of list) {
    const plan = free({ ...input, cuisines: ['asiatisk'], picks: [{ title, days: 1 }] });
    assert.ok(plan.days.length === 5 && plan.days.every((d) => d.meals[0].title === title), title);
    assert.ok(Math.abs(plan.total - price) <= 1, title + ': ' + plan.total + ' og ' + price);
  }
  assert.ok(listRecipes({ ...input, diets: ['vegetarisk'] }).every((r) => !byTitle.get(r.title).tags.has('okse')));
  assert.throws(() => free({ ...input, picks: [{ title: 'Klassisk lasagne', days: 5 }] }), /meget lette/);
  assert.throws(() => free({ ...input, diets: ['vegetarisk'], picks: [{ title: 'Chili con carne', days: 5 }] }), /fravalg/);
});

test('kalorier findes for alle varer og er rimelige', () => {
  for (const item of catalog.values()) if (!item.pantry) assert.ok(item.kcal >= 0.1, item.id);
  for (const r of recipes) {
    const [low, high] = r.type === 'aftensmad' ? [250, 1400] : [150, 1100];
    assert.ok(r.kcal >= low && r.kcal <= high, r.title + ': ' + r.kcal);
  }
  const plan = free({ meals: ['frokost', 'aftensmad'] });
  for (const d of plan.days) for (const m of d.meals) assert.ok(m.kcal > 0, m.title);
});

test('alle retter har mængder og en grundig vejledning', () => {
  assert.equal(GUIDES.size, recipes.length);
  for (const r of recipes) {
    assert.ok(GUIDES.has(r.title), 'mangler vejledning: ' + r.title);
    for (const i of r.items) assert.ok(i.amount > 0, r.title + ': ' + i.item.id + ' mangler mængde');
    assert.ok(r.steps.length >= 4, r.title);
    assert.ok(r.steps.every((s) => !s.includes('{') && /[.!]$/.test(s)), r.title);
  }
  assert.equal(scaleStep('Kog 2 tsk. salt i 4 dl vand, og tilsæt 200 g.', 0.5), 'Kog 1 tsk. salt i 2 dl vand, og tilsæt 100 g.');
  const meal = free({ dates: dates.slice(0, 1), people: 2, picks: [{ title: 'Chili con carne', days: 1 }], fill: false }).days[0].meals[0];
  assert.ok(meal.ingredients.includes('1 spsk. olie') && meal.ingredients.includes('salt og peber'), meal.ingredients.join(', '));
  assert.ok(meal.steps.some((s) => s.startsWith('Skyl 150 g ris i en sigte. Kog dem i en gryde med 3 dl vand')), meal.steps.join(' | '));
});

test('det, man har i køkkenet, bruges, og rester fra pakkerne vises', async () => {
  const { aisleOf, AISLES } = await import('./aisles.js');
  const pick = [{ title: 'Chili con carne', days: 1 }];
  const base = free({ dates: dates.slice(0, 1), people: 4, picks: pick, fill: false });
  const withStock = free({ dates: dates.slice(0, 1), people: 4, picks: pick, fill: false, have: [{ id: 'ris', amount: 1000 }, { id: 'løg', amount: 50 }, { id: 'findesikke', amount: 5 }] });
  assert.ok(base.shopping.some((s) => s.itemId === 'ris'));
  assert.ok(!withStock.shopping.some((s) => s.itemId === 'ris'), 'ris skal ikke købes');
  assert.deepEqual(withStock.kitchen.map((k) => k.text).sort(), ['300 g ris', '50 g løg (ca. 1 stk.)'].sort());
  assert.ok(withStock.total < base.total);
  // 500 g hakket oksekød i en 400 g-pakke giver en rest, og forslagene er andre retter med varen
  for (const l of base.leftovers) {
    assert.ok(l.amount > 0 && l.text && l.ideas.every((t) => t !== 'Chili con carne'), l.text);
  }
  assert.ok(base.leftovers.some((l) => l.itemId === 'ris' && l.ideas.length), JSON.stringify(base.leftovers));
  for (const s of base.shopping) {
    assert.ok(AISLES.includes(s.aisle) && s.saved >= 0, s.name);
    if (!s.storeId) assert.equal(s.saved, 0);
  }
  assert.equal(aisleOf('ærter'), 'Frost');
  assert.equal(aisleOf('pasta'), 'Kolonial');
});

test('favoritter foreslås oftere, og fravalgte retter aldrig', () => {
  const liked = 'Linsebolognese';
  let hits = 0;
  for (let n = 0; n < 20; n++) {
    const plan = free({ likes: [liked], dislikes: ['Chili con carne', 'Spaghetti med kødsauce'] });
    const titles = plan.days.flatMap((d) => d.meals.map((m) => m.title));
    assert.ok(!titles.includes('Chili con carne') && !titles.includes('Spaghetti med kødsauce'));
    if (titles.includes(liked)) hits++;
  }
  assert.ok(hits >= 5, 'favoritten kom kun med ' + hits + ' gange');
  const own = free({ dislikes: ['Chili con carne'], picks: [{ title: 'Chili con carne', days: 1 }] });
  assert.ok(own.days.some((d) => d.meals.some((m) => m.title === 'Chili con carne')), 'eget valg skal stadig respekteres');
});

test('prishistorikken vurderer tilbud', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  process.env.PRISHISTORIK = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pris-')), 'p.json');
  const { recordPrices, judgePrices } = await import('./pricehistory.js?test');
  const o = (id, price, from) => ({ id, storeId: 'netto', name: 'Spaghetti', size: '500 g', price, validFrom: from, validTo: from });
  recordPrices([o('a', 10, '2026-11-01'), o('b', 9, '2026-11-08'), o('c', 8, '2026-11-15')], '2026-11-15');
  const cheap = judgePrices([o('d', 5, '2026-12-20')], catalog, '2026-12-21').get('d');
  assert.ok(cheap.good && cheap.stockUp && /Laveste pris/.test(cheap.text), JSON.stringify(cheap));
  const normal = judgePrices([o('e', 10, '2026-12-20')], catalog, '2026-12-21').get('e');
  assert.ok(normal && !normal.good, JSON.stringify(normal));
  const meat = judgePrices([{ id: 'f', storeId: 'netto', name: 'Hakket oksekød', size: '500 g', price: 25, validFrom: '2026-12-20', validTo: '2026-12-26' }], catalog, '2026-12-21').get('f');
  assert.ok(meat.good && !meat.stockUp, 'fersk kød skal ikke købes ind til senere');
  // Tilbud fra samme uge tæller ikke som tidligere priser
  const sameWeek = judgePrices([o('g', 7.5, '2026-11-15')], catalog, '2026-12-21').get('g');
  assert.ok(!/Laveste/.test(sameWeek?.text ?? ''), JSON.stringify(sameWeek));
});

test('store svar pakkes med gzip, og små svar sendes som de er', async (t) => {
  const web = await listen(app);
  t.after(() => web.close());
  const big = await fetch(`${urlOf(web)}/api/catalog`, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(big.headers.get('content-encoding'), 'gzip');
  assert.ok((await big.json()).some((c) => c.id === 'løg'));
  const plain = await new Promise((resolve) => http.get(`${urlOf(web)}/api/catalog`, { headers: { 'accept-encoding': 'identity' } }, (res) => {
    let body = '';
    res.on('data', (c) => { body += c; });
    res.on('end', () => resolve({ enc: res.headers['content-encoding'], body }));
  }));
  assert.equal(plain.enc, undefined);
  assert.ok(JSON.parse(plain.body).length > 50);
});
