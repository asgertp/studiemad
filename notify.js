// Notifikationer til telefonen: nye tilbudsaviser og ekstraordinært gode tilbud i de valgte butikker.
import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';
import { catalog } from './catalog.js';
import { bargains } from './bargains.js';

export { bargains };

const file = () => process.env.BESKEDER ?? path.join(import.meta.dirname, 'beskeder.json');
const HOURS = [8, 21]; // ingen beskeder om natten

const kr = (n) => `${n.toLocaleString('da-DK', { minimumFractionDigits: n % 1 ? 2 : 0 })} kr.`;
const day = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('da-DK', { weekday: 'long', day: 'numeric', month: 'long' });
const names = (list) => new Intl.ListFormat('da-DK').format(list);

/** Beskeder, der ikke er sendt før. stores: valgte butikker med leaflet. sent: nøgler på det, der er sendt. */
export function buildMessages({ stores, offers, sent, today }) {
  const messages = [];
  const nameOf = new Map(stores.map((s) => [s.id, s.name]));
  const group = (kind, dateOf, text) => {
    const byDate = new Map();
    for (const s of stores) {
      const date = s.leaflet && dateOf(s.leaflet);
      if (date && !sent[`${kind}:${s.id}:${date}`]) byDate.set(date, [...(byDate.get(date) ?? []), s]);
    }
    for (const [date, list] of byDate) {
      messages.push({ kind: 'leaflets', keys: list.map((s) => `${kind}:${s.id}:${date}`), url: '/#stores', ...text(date, list) });
    }
  };
  group('start', (l) => (l.from === today ? l.from : null), (date, list) => ({
    title: `Ny tilbudsavis i dag: ${names(list.map((s) => s.name))}`,
    body: list.map((s) => `${s.name}: til og med ${day(s.leaflet.to)}`).join('\n'),
  }));
  group('next', (l) => l.next, (date, list) => ({
    title: `Ny tilbudsavis ${day(date)}`, body: `${names(list.map((s) => s.name))} skifter avis.`,
  }));
  const deals = bargains(offers.filter((o) => nameOf.has(o.storeId) && o.validTo >= today)).filter(({ offer }) => !sent[`deal:${offer.id}`]);
  if (deals.length) {
    const top = deals.slice(0, 4).map(({ offer, percent }) => `${offer.name}${offer.size ? `, ${offer.size}` : ''}: ${kr(offer.price)} i ${nameOf.get(offer.storeId)} (ca. ${percent} % under normalt)${offer.validFrom > today ? ` fra ${day(offer.validFrom)}` : ''}`);
    messages.push({
      kind: 'deals', keys: deals.map(({ offer }) => `deal:${offer.id}`), url: '/#offers',
      title: deals.length === 1 ? 'Ekstraordinært godt tilbud' : `${deals.length} ekstraordinært gode tilbud`,
      body: top.join('\n') + (deals.length > 4 ? `\n… og ${deals.length - 4} mere i appen` : ''),
    });
  }
  return messages;
}

// Kun de store telefon- og browserfirmaers egne servere må få beskeder
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export function validEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && PUSH_HOSTS.test(url.hostname);
  } catch { return false; }
}

let state = null;
function load() {
  if (!state) {
    try { state = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      state = { keys: webpush.generateVAPIDKeys(), devices: [] };
      save();
    }
  }
  return state;
}
function save() {
  fs.writeFileSync(file(), JSON.stringify(state));
}

export const publicKey = () => load().keys.publicKey;

/** Hver enhed husker selv, hvad den har fået, så en ny telefon også får de aktuelle tilbud. */
export function addDevice(subscription, prefs) {
  const { devices } = load();
  const known = devices.find((d) => d.subscription.endpoint === subscription.endpoint);
  if (known) Object.assign(known, { subscription, prefs });
  else devices.push({ subscription, prefs, sent: {} });
  save();
}
export function removeDevice(endpoint) {
  load().devices = state.devices.filter((d) => d.subscription.endpoint !== endpoint);
  save();
}

async function push(device, { title, body, url }) {
  const { keys } = load();
  try {
    await webpush.sendNotification(device.subscription, JSON.stringify({ title, body, url }), {
      // Kontaktfeltet kræves af standarden. Det indeholder med vilje ingen personlige oplysninger
      vapidDetails: { subject: 'mailto:noreply@example.com', ...keys }, TTL: 12 * 3600, timeout: 15000,
    });
    return true;
  } catch (err) {
    // 404 og 410 betyder, at telefonen har slået notifikationer fra eller slettet appen
    if (err.statusCode === 404 || err.statusCode === 410) removeDevice(device.subscription.endpoint);
    console.error('Notifikation:', err.statusCode ?? '', err.body || err.message);
    return false;
  }
}

export async function sendTest(endpoint) {
  const device = load().devices.find((d) => d.subscription.endpoint === endpoint);
  return Boolean(device) && push(device, { title: 'Studiemad', body: 'Notifikationer virker. Du får besked om nye tilbudsaviser og ekstraordinært gode tilbud.', url: '/#stores' });
}

let busy = false;
/** Sender det, som hver enhed ikke har fået endnu. */
export async function notifyDevices({ stores, offers, today, hour = new Date().getHours() }) {
  if (busy || !load().devices.length || hour < HOURS[0] || hour >= HOURS[1]) return;
  busy = true;
  try {
    for (const device of [...state.devices]) {
      for (const message of buildMessages({ stores, offers, sent: device.sent, today })) {
        if (!device.prefs[message.kind] || !await push(device, message)) continue;
        for (const key of message.keys) device.sent[key] = today;
      }
      // Glem det, der er over to måneder gammelt
      const oldest = new Date(Date.parse(today) - 60 * 864e5).toISOString().slice(0, 10);
      for (const [key, date] of Object.entries(device.sent)) if (date < oldest) delete device.sent[key];
    }
    save();
  } finally { busy = false; }
}
