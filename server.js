import express from 'express';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { selectedStores, selectStores } from './selection.js';
import { addDevice, bargains, publicKey, removeDevice, sendTest, validEndpoint } from './notify.js';
import { checkNow, notifyNow, getOffers, getStores, isoDate, keepUpdated } from './offers.js';
import { OfferError } from './vareinfo.js';
import { matchOffers } from './freeplan.js';
import { CUISINES } from './cuisines.js';
import { createPlan, PlanError } from './mealplan.js';
import { createFreePlan, DIETS, listRecipes } from './freeplan.js';
import { catalog } from './catalog.js';
import { judgePrices, recordPrices } from './pricehistory.js';

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
  && new Date(s).toISOString().startsWith(s);

const PlanRequest = z.object({
  storeIds: z.array(z.string()).min(1, 'Vælg mindst én butik.'),
  startDate: z.string().refine(isDate, 'Vælg en gyldig dato.'),
  days: z.number().int().min(1).max(7),
  people: z.number().int().min(1).max(12),
  budget: z.number().positive().max(20000).nullable(),
  meals: z.array(z.enum(['morgenmad', 'frokost', 'aftensmad'])).min(1, 'Vælg mindst ét måltid.'),
  avoid: z.string().max(500),
  wishes: z.string().max(500).default(''),
  diets: z.array(z.enum(Object.keys(DIETS))).default([]),
  maxMinutes: z.number().int().positive().nullable().default(null),
  recent: z.array(z.string().max(100)).max(100).default([]),
  picks: z.array(z.object({ title: z.string().max(100), days: z.number().int().min(1).max(7) })).max(21).default([]),
  fill: z.boolean().default(true),
  highProtein: z.boolean().default(false),
  organic: z.boolean().default(false),
  cuisines: z.array(z.enum(Object.keys(CUISINES))).default([]),
  fewTrips: z.boolean().default(false),
  trips: z.enum(['one', 'few', 'fresh']).optional(),
  easy: z.boolean().default(false),
  have: z.array(z.object({ id: z.string().max(40), amount: z.number().positive().max(100000) })).max(150).default([]),
  likes: z.array(z.string().max(100)).max(300).default([]),
  dislikes: z.array(z.string().max(100)).max(300).default([]),
  useAi: z.boolean().default(false),
});

export function datesFrom(start, count) {
  const [y, m, d] = start.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => isoDate(new Date(y, m - 1, d + i)));
}

// Tilbud på varer, som opskrifterne bruger
const recognised = (offers) => new Set([...matchOffers(offers).values()].flat().map((o) => o.offer.id));

export const app = express();
app.use(express.json({ limit: '20kb' }));
// Store svar pakkes, så tilbudslisten hentes hurtigt på mobildata i butikken
app.use((req, res, next) => {
  if (!/\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) return next();
  const json = res.json.bind(res);
  res.json = (body) => {
    const text = JSON.stringify(body);
    if (text === undefined || text.length < 2000) return json(body);
    res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    return res.send(zlib.gzipSync(text, { level: 6 }));
  };
  next();
});
app.use(express.static(path.join(import.meta.dirname, 'public')));

app.get('/api/stores', async (req, res) => {
  res.json({ ...(await getStores()), cuisines: CUISINES, selected: selectedStores(), aiAvailable: Boolean(process.env.ANTHROPIC_API_KEY) });
});

app.post('/api/selection', (req, res) => {
  const parsed = z.array(z.string().max(30)).max(50).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Ugyldigt valg af butikker.' });
  selectStores(parsed.data);
  checkNow();
  res.json({});
});

const Subscription = z.object({
  subscription: z.object({
    endpoint: z.string().max(1000).refine(validEndpoint), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
  }),
  prefs: z.object({ leaflets: z.boolean(), deals: z.boolean() }),
});

app.get('/api/push', (req, res) => res.json({ publicKey: publicKey() }));
app.post('/api/push', async (req, res) => {
  const parsed = Subscription.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Telefonens tilmelding kunne ikke bruges.' });
  const { subscription, prefs } = parsed.data;
  addDevice(subscription, prefs);
  if (req.query.test && !await sendTest(subscription.endpoint)) {
    return res.status(502).json({ error: 'Testbeskeden kunne ikke sendes. Prøv igen om lidt.' });
  }
  res.json({});
  notifyNow();
});
app.delete('/api/push', (req, res) => {
  removeDevice(String(req.body?.endpoint ?? ''));
  res.json({});
});

app.get('/api/offers', async (req, res) => {
  const storeIds = String(req.query.stores ?? '').split(',');
  const today = isoDate(new Date());
  const offers = await getOffers({ storeIds, from: today, to: datesFrom(today, 14).at(-1) });
  const used = recognised(offers);
  const deals = new Map(bargains(offers).map((d) => [d.offer.id, d.percent]));
  recordPrices(offers, today);
  const verdicts = judgePrices(offers, catalog, today);
  res.json(offers.map((o) => ({ ...o, food: used.has(o.id), ...(deals.has(o.id) && { deal: deals.get(o.id) }), ...(verdicts.has(o.id) && { verdict: verdicts.get(o.id) }) })));
});

async function readRequest(body) {
  const parsed = PlanRequest.safeParse(body);
  if (!parsed.success) throw new PlanError(parsed.error.issues[0].message, 400);
  const { storeIds, startDate, days, ...rest } = parsed.data;
  if (startDate < isoDate(new Date())) throw new PlanError('Startdatoen kan ikke ligge i fortiden.', 400);
  const dates = datesFrom(startDate, days);
  const offers = await getOffers({ storeIds, from: startDate, to: dates.at(-1) });
  if (!offers.length) {
    throw new PlanError('Der er endnu ingen tilbud for den periode i dine butikker. Vælg en tidligere dato eller flere butikker.', 422);
  }
  return { ...rest, dates, offers };
}

// Varer, man kan skrive under Det har jeg allerede
app.get('/api/catalog', (req, res) => {
  res.json([...catalog.values()].filter((i) => !i.pantry).map(({ id, name, unit, pack }) => ({ id, name, unit, pack }))
    .sort((a, b) => a.name.localeCompare(b.name, 'da')));
});

app.post('/api/recipes', async (req, res) => {
  res.json(listRecipes(await readRequest(req.body)));
});

app.post('/api/plan', async (req, res) => {
  const request = await readRequest(req.body);
  if (!request.useAi || request.easy) return res.json(createFreePlan(request));
  if (request.picks.length) throw new PlanError('AI-planer kan ikke bruge dine valgte retter. Slå AI fra, eller fjern valgene.', 400);
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new PlanError('AI-nøglen mangler. Indsæt den i filen .env, og genstart appen.', 503);
  }
  const used = recognised(request.offers);
  res.json(await createPlan({ ...request, offers: request.offers.filter((o) => used.has(o.id)) }));
});

app.use((err, req, res, next) => {
  const known = err instanceof PlanError || err instanceof OfferError;
  if (!known) console.error(err);
  res.status(err.status ?? (known ? 502 : 500)).json({ error: known ? err.message : 'Noget gik galt. Prøv igen.' });
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lan = process.argv.includes('--lan');
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, lan ? '0.0.0.0' : '127.0.0.1', (err) => {
    if (err) {
      console.error(err.code === 'EADDRINUSE' ? `Port ${port} er allerede i brug.` : err);
      process.exit(1);
    }
    keepUpdated();
    console.log(`Studiemad kører på http://localhost:${port}`);
    if (!lan) return;
    for (const net of Object.values(os.networkInterfaces()).flat()) {
      if (net.family === 'IPv4' && !net.internal) console.log(`På telefonen (samme wifi): http://${net.address}:${port}`);
    }
  });
}
