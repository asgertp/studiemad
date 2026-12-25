const $ = (sel) => document.querySelector(sel);
const kr = (n) => `${n.toLocaleString('da-DK', { maximumFractionDigits: 2 })} kr.`;
const day = (iso, opts = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Date(`${iso}T12:00`).toLocaleDateString('da-DK', opts);
const short = (iso) => day(iso, { day: 'numeric', month: 'numeric' });

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));

// Al tekst indsættes som tekst, aldrig som HTML
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

let stores = [];
let selected = load('stores', null);
let plan = load('plan', null);
let bought = load('bought', []);
let picks = load('picks', []); // [{ title, type, days }]
let dishes = [];
let cuisineNames = {}; // id -> navn, fra serveren
let cuisines = load('cuisines', []);
let recent = load('recent', []); // de seneste retter, så nye planer varierer
let stock = load('stock', []); // [{ id, name, unit, amount }] det, man har i køkkenet
let ratings = load('ratings', {}); // titel -> 1 (favorit) eller -1 (ikke igen)
let spent = load('spent', []); // [{ key, date, price, saved }] varer, der er krydset af som købt
let catalogList = [];
const storeOf = (id) => stores.find((s) => s.id === id);

let offline = false; // svaret kom fra telefonens eget lager
// På GitHub Pages er der ingen server. Så beregnes alt på telefonen med local-api.js
const local = globalThis.STUDIEMAD_STATIC ? await import('./local-api.js') : null;
async function api(url, options) {
  if (local) {
    const body = await local.handle(url, options);
    offline = local.saved();
    return body;
  }
  let res;
  try { res = await fetch(url, options); } catch { throw new Error('Ingen forbindelse til appens server.'); }
  offline = res.headers.has('X-Gemt');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Noget gik galt. Prøv igen.');
  return body;
}

function dot(store) {
  const node = el('span', { className: 'dot' });
  node.style.background = store.color;
  return node;
}

const localToday = () => new Date().toLocaleDateString('sv-SE');
const weekday = (iso) => day(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const names = (list) => new Intl.ListFormat('da-DK').format(list);

function leafletText({ leaflet }) {
  if (!leaflet) return null;
  const now = leaflet.to ? `Avisen gælder til og med ${weekday(leaflet.to)}. ` : 'Ingen aktiv tilbudsavis. ';
  return now + (leaflet.next ? `Ny avis starter ${weekday(leaflet.next)}.` : 'Næste avis er ikke offentliggjort endnu.');
}

const clock = (iso) => {
  const d = new Date(iso);
  const date = d.toLocaleDateString('sv-SE');
  return `${date === localToday() ? 'i dag' : `den ${short(date)}`} kl. ${d.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' })}`;
};
const wait = (n) => (n ? ` · ca. ${n} min. tilbage` : '');

/** Butikkens status som [klasse, tekst]. Er valget lige ændret, kender computeren det ikke endnu. */
function statusText(store) {
  if (!selected.includes(store.id)) return ['', 'Slået fra'];
  const s = store.status;
  if (!s) return ['busy', 'Sættes i kø …'];
  return {
    klar: ['ready', `✓ Klar${s.at ? ` · hentet ${clock(s.at)}` : ''}`],
    'i gang': ['busy', `Henter avisen${s.percent == null ? '' : ` · ${s.percent} % · ${s.found} tilbud fundet`}${wait(s.minutes)}`],
    venter: ['busy', `Venter på at blive hentet${s.minutes ? ` · klar om ca. ${s.minutes} min.` : ''}`],
    fejl: ['error', 'Kunne ikke hentes. Appen prøver igen inden for en time.'],
    'ingen avis': ['', 'Har ingen avis på eTilbudsavis lige nu'],
  }[s.state];
}

function renderStatus() {
  for (const node of document.querySelectorAll('#stores .status')) {
    const [kind, text] = statusText(storeOf(node.dataset.id));
    node.className = `status ${kind}`;
    node.textContent = text;
    const bar = storeOf(node.dataset.id).status?.percent;
    node.style.setProperty('--done', kind === 'busy' && bar ? `${bar}%` : '0%');
  }
}

function statusNode(store) {
  const node = el('span', { className: 'status' });
  node.dataset.id = store.id;
  return node;
}

function renderNews() {
  const mine = stores.filter((s) => selected.includes(s.id) && s.leaflet);
  const lines = [];
  const started = mine.filter((s) => s.leaflet.from === localToday()).map((s) => s.name);
  if (started.length) lines.push(`Ny tilbudsavis i dag: ${names(started)}.`);
  for (const date of [...new Set(mine.map((s) => s.leaflet.next).filter(Boolean))].sort()) {
    lines.push(`Ny tilbudsavis ${weekday(date)}: ${names(mine.filter((s) => s.leaflet.next === date).map((s) => s.name))}.`);
  }
  $('#news').hidden = !lines.length;
  $('#news').replaceChildren(...lines.map((l) => el('div', {}, l)));
}

function renderStores() {
  renderNews();
  $('#stores').replaceChildren(...stores.map((store) => el('label', { className: 'item' },
    dot(store),
    el('span', { className: 'grow' }, store.name, statusNode(store),
      store.offerCount === undefined ? null : el('span', { className: 'muted' }, store.offerCount ? `${store.offerCount} tilbud` : 'Ingen tilbud hentet'),
      leafletText(store) ? el('span', { className: 'muted' }, leafletText(store)) : null),
    el('input', {
      type: 'checkbox',
      checked: selected.includes(store.id),
      onchange: (e) => {
        selected = e.target.checked ? [...selected, store.id] : selected.filter((id) => id !== store.id);
        save('stores', selected);
        store.status = null;
        sendSelection(1500);
        renderNews();
        renderStatus();
        updateNext();
      },
    }))));
  renderStatus();
}

const offerRow = (o, showStore = false) => el('div', { className: 'item' },
  el('span', { className: 'grow' },
    showStore ? el('span', { className: 'store-tag' }, storeOf(o.storeId)?.name ?? o.storeId) : null,
    o.name,
    el('span', { className: 'muted' }, `${o.size ? `${o.size} · ` : ''}${o.note === 'kun medlemmer' ? 'kun medlemmer · ' : ''}gælder ${short(o.validFrom)}–${short(o.validTo)}`),
    o.deal ? el('span', { className: 'deal' }, `Ca. ${o.deal} % under normal pris`) : null,
    o.verdict ? el('span', { className: o.verdict.good ? 'deal' : 'muted' }, o.verdict.text) : null),
  el('span', { className: 'price' }, o.price ? `${o.note === 'fra' ? 'fra ' : ''}${kr(o.price)}` : 'Se avisen'));

// Varer til opskrifterne først, og 60 ad gangen, så siden er hurtig på telefonen
function offerRows(list) {
  const sorted = [...list].sort((a, b) => b.food - a.food);
  if (sorted.length <= 60) return sorted.map((o) => offerRow(o));
  const more = el('button', { type: 'button', className: 'more', onclick: () => {
    const next = sorted.splice(0, 60).map((o) => offerRow(o));
    more.before(...next);
    if (sorted.length) more.textContent = `Vis flere (${sorted.length} tilbage)`;
    else more.remove();
  } });
  const first = sorted.splice(0, 60).map((o) => offerRow(o));
  more.textContent = `Vis flere (${sorted.length} tilbage)`;
  return [...first, more];
}

// Fortæller appen på computeren, hvilke butikker der skal gennemgås
let selectionTimer = null;
function sendSelection(wait) {
  clearTimeout(selectionTimer);
  selectionTimer = setTimeout(() => {
    api('/api/selection', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(selected) })
      .then(() => { if (wait) refresh(); }).catch(() => {});
  }, wait);
}

let offerCache = {};
async function renderOffers() {
  const box = $('#offers');
  if (!selected.length) return box.replaceChildren(el('p', { className: 'muted' }, 'Vælg mindst én butik under Butikker.'));
  const wanted = selected.join(',');
  try {
    if (offerCache.key !== wanted) offerCache = { key: wanted, offers: await api(`/api/offers?stores=${encodeURIComponent(wanted)}`) };
    const { offers } = offerCache;
    if (wanted !== selected.join(',')) return;
    const words = $('#offer-search').value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = offers.filter((o) => (o.food || !$('#recipe-offers').checked)
      && words.every((w) => o.name.toLowerCase().includes(w)));
    const deals = shown.filter((o) => o.deal).sort((a, b) => b.deal - a.deal);
    // Holdbare varer til god pris, billigst pr. vare først
    const stockUp = shown.filter((o) => o.verdict?.stockUp).slice(0, 15);
    $('#deals').replaceChildren(
      ...(stockUp.length ? [el('h2', {}, 'Køb ind nu'), el('p', { className: 'muted' }, 'Holdbare varer til en god pris. Køb gerne lidt ekstra, mens de er billige, og skriv dem under Det har jeg allerede.'), ...stockUp.map((o) => offerRow(o, true))] : []),
      ...(deals.length ? [el('h2', {}, 'Ekstraordinært gode tilbud'), ...deals.map((o) => offerRow(o, true))] : []));
    box.replaceChildren(...stores.filter((s) => selected.includes(s.id)).flatMap((store) => [
      el('h2', {}, store.name),
      ...(leafletText(store) ? [el('p', { className: 'muted' }, leafletText(store))] : []),
      ...(shown.some((o) => o.storeId === store.id) ? [] : [el('p', { className: 'muted' }, 'Ingen tilbud at vise.')]),
      ...offerRows(shown.filter((o) => o.storeId === store.id)),
    ]));
  } catch (err) {
    box.replaceChildren(el('p', { className: 'error' }, err.message));
  }
}

// Varer, man har byttet ud på indkøbslisten, og som bruges i måltidet
const swapsFor = (meal, date) => plan.shopping.filter((s) => s.original && s.kind === 'bytte' && s.uses.includes(date) && meal.itemIds?.includes(s.original.itemId));

const easyText = (meal) => [
  `Mængderne er til alle ${meal.portions} portioner. Regn med længere tid, og brug evt. to gryder eller fade.`,
  meal.fresh.length ? `Frys ikke ${names(meal.fresh)}. Gem det, og kom det på, når du serverer.` : '',
  'Fordel resten i flade bøtter med låg eller fryseposer, og køl dem hurtigt ned.',
  meal.freeze ? `Stil maden til i morgen i køleskabet, og frys ${meal.freeze} ${meal.freeze === 1 ? 'portion' : 'portioner'} samme dag. Skriv ret og dato på. De holder ca. 2-3 måneder i fryseren, så du behøver ikke spise dem dagene efter hinanden.` : 'Stil maden til i morgen i køleskabet.',
].filter(Boolean).join(' ');

// Det, der skal tø op til måltidet, når der er taget højde for byttede varer
const thawFor = (meal, date) => {
  const swaps = swapsFor(meal, date);
  return [...(meal.thaw ?? []).filter((name) => !swaps.some((s) => s.original.itemName === name)),
    ...swaps.filter((s) => s.freezeFor?.includes(date)).map((s) => s.name)];
};

/** Er tilbuddene i planen udløbet, eller er der kommet nye aviser, siden planen blev lavet? */
function staleReasons(p = plan) {
  const today = localToday();
  const last = p.days.at(-1)?.date;
  if (!p.made || !last || last < today) return [];
  const madeDay = new Date(p.made).toLocaleDateString('sv-SE');
  const reasons = [];
  if (p.shopping.some((s, i) => s.storeId && s.validTo && s.validTo < today && !bought.includes(i))) reasons.push('Nogle af tilbuddene i planen er udløbet.');
  const fresh = stores.filter((s) => selected.includes(s.id) && s.leaflet?.from && s.leaflet.from > madeDay && s.leaflet.from <= today);
  if (fresh.length) reasons.push(`Der er kommet nye tilbudsaviser fra ${names(fresh.map((s) => s.name))}, siden du lavede ${p.easy ? 'retten' : 'planen'}.`);
  return reasons;
}

function staleNotice() {
  const reasons = staleReasons();
  if (!reasons.length || !plan.input) return [];
  const status = plan.easy ? $('#easy-status') : $('#status');
  const again = el('button', { type: 'button', className: 'small', onclick: async () => {
    const input = { ...plan.input, startDate: plan.input.startDate < localToday() ? localToday() : plan.input.startDate };
    const dish = input.picks?.[0]?.title;
    if (await makePlan(input, status, plan.easy ? `${dish ?? 'Retten'} er lavet igen med de nye tilbud.` : 'Planen er lavet igen med de nye tilbud.')) (plan.easy ? $('#easy-plan') : $('#plan')).scrollIntoView();
  } }, plan.easy ? 'Lav retten igen med de nye tilbud' : 'Lav planen igen med de nye tilbud');
  return [el('div', { className: 'stale', role: 'status' }, ...reasons.map((r) => el('p', {}, r)),
    el('p', { className: 'muted' }, plan.easy && !plan.input.picks?.length ? 'Appen vælger den ret, der passer bedst til de nye tilbud. Det, du har krydset af som købt, nulstilles.' : `Samme ${plan.easy ? 'ret' : 'retter'}, men med de nye priser og tilbud. Det, du har krydset af som købt, nulstilles.`),
    again)];
}

// Dagens retter under overskrifterne morgenmad, frokost og aftensmad
const MEAL_ORDER = [['morgenmad', 'Morgenmad'], ['frokost', 'Frokost'], ['aftensmad', 'Aftensmad']];
const mealsByType = (meals, render) => MEAL_ORDER.flatMap(([type, label]) => {
  const list = meals.filter((m) => m.type === type);
  return list.length ? [el('h3', { className: 'meal-type' }, label), ...list.map(render)] : [];
});

function renderPlan() {
  if (!plan) return;
  const over = plan.budget && plan.total > plan.budget;
  // En meget let plan vises på sin egen fane
  $(plan.easy ? '#plan' : '#easy-plan').replaceChildren(...(plan.easy ? [el('p', { className: 'muted' }, 'Din nuværende plan ligger under Meget let. Laver du en ny her, erstatter den planen.')] : []));
  $(plan.easy ? '#easy-plan' : '#plan').replaceChildren(
    ...staleNotice(),
    el('h2', {}, `Anslået pris: ${kr(plan.total)}`),
    ...(over ? [el('p', { className: 'error' }, `Planen er ${kr(plan.total - plan.budget)} over budgettet.`)] : []),
    ...plan.days.flatMap((d) => [
      el('h2', {}, day(d.date)),
      ...(d.meals.length > 1 && d.meals.every((m) => m.kcal) ? [el('p', { className: 'muted' }, `Ca. ${d.meals.reduce((s, m) => s + m.kcal, 0).toLocaleString('da-DK')} kcal pr. person i alt`)] : []),
      ...(d.meals.length ? [] : [el('p', { className: 'muted' }, 'Ingen ret valgt.')]),
      ...mealsByType(d.meals, (meal) => meal.leftover ? el('div', { className: 'leftover' },
        el('h3', {}, `Rester: ${meal.title}`),
        el('span', { className: 'muted' }, `${meal.frozen ? 'Tø op i køleskabet fra dagen før, og varm' : 'Varm'} igennem til mindst 75 grader.${meal.kcal ? ` Ca. ${meal.kcal} kcal pr. person.` : ''}${meal.fresh?.length ? ` Server med ${names(meal.fresh)}.` : ''}`)) : el('details', {},
        el('summary', {}, el('h3', {}, meal.title), el('span', { className: 'muted' }, `${meal.minutes} min.${meal.kcal ? ` · ca. ${meal.kcal} kcal` : ''}${meal.protein ? ` · ca. ${meal.protein} g protein pr. person` : ''}${meal.portionDays > 1 ? ` · stor portion til ${meal.portionDays} dage` : ''}`)),
        ...(meal.portions ? [el('p', { className: 'tip' }, easyText(meal))] : meal.portionDays > 1 ? [el('p', {}, `Mængderne er til alle ${meal.portionDays} dage. Regn med længere tid, og brug evt. to gryder eller fade. Køl resten hurtigt ned, og stil den i køleskabet.${meal.portionDays > (meal.keepsDays ?? 3) ? ` Frys det, der skal spises efter den ${['første', 'anden', 'tredje'][(meal.keepsDays ?? 3) - 1]} dag.` : ''}`)] : []),
        ...(thawFor(meal, d.date).length ? [el('p', { className: 'tip' }, `Dagen før: Tag ${names(thawFor(meal, d.date))} op af fryseren, og tø op i køleskabet.`)] : []),
        ...swapsFor(meal, d.date).map((s) => el('p', { className: 'tip' }, `Byttet: Brug ${s.name} (${s.amount}) i stedet for ${s.original.name}.${s.tip ? ` ${s.tip}` : ''}`)),
        mealActions(meal),
        el('strong', {}, 'Ingredienser'),
        el('ul', {}, ...meal.ingredients.map((i) => el('li', {}, i))),
        el('strong', {}, 'Sådan gør du'),
        el('ol', {}, ...meal.steps.map((s) => el('li', {}, s))))),
    ]),
    el('p', { className: 'muted' }, 'Opskrifterne er skrevet med AI og ikke prøvelavet. Tjek altid varedeklarationen ved allergi.'));
}

function replaceItem(i, next) {
  logPurchase(i, false);
  plan.shopping[i] = next;
  plan.total = Math.round(plan.shopping.reduce((s, x) => s + x.price, 0));
  bought = bought.filter((n) => n !== i);
  save('plan', plan);
  save('bought', bought);
  renderPlan();
  renderList();
}

const where = (o) => (o.storeId ? `på tilbud i ${storeOf(o.storeId)?.name ?? o.storeId}` : 'uden tilbud, anslået pris');

// Alternativerne følger med madplanen, så de kan ses uden forbindelse i butikken
function alternativePanel(item, i) {
  const source = item.original ?? item;
  const options = (source.alternatives ?? []).filter((o) => !(o.name === item.name && o.storeId === item.storeId));
  const panel = el('div', { className: 'alternatives', hidden: true },
    ...(options.length ? options : []).map((o, n) => el('div', { className: 'item' },
      el('span', { className: 'grow' }, n ? null : el('strong', { className: 'deal' }, 'Bedste alternativ'), o.name,
        el('span', { className: 'muted' }, `${o.amount} · ${kr(o.price)} · ${where(o)}`),
        o.tip ? el('span', { className: 'muted' }, o.tip) : null),
      el('button', {
        type: 'button', className: 'small',
        onclick: () => replaceItem(i, { ...o, buyOn: source.buyOn, uses: source.uses, original: source }),
      }, 'Vælg'))),
    ...(options.length ? [] : [el('p', { className: 'muted' }, 'Der er ikke noget oplagt alternativ. Prøv varen uden tilbud eller en anden butik.')]),
    ...(item.original ? [el('button', { type: 'button', className: 'small', onclick: () => replaceItem(i, item.original) }, `Fortryd, brug ${item.original.name}`)] : []));
  return panel;
}

const weekdays = (dates) => names(dates.map((d) => day(d, { weekday: 'long' })));

function listRow(item, i, extra = []) {
  const details = [
    ...extra,
    item.amount + (item.validTo ? ` · tilbud ${short(item.validFrom)}–${short(item.validTo)}` : ''),
    item.uses ? `Bruges ${weekdays(item.uses)}` : null,
    item.original ? `I stedet for ${item.original.name}` : null,
    item.organic ? 'Køb den økologisk. Prisen er anslået for den almindelige vare' : null,
  ].filter(Boolean);
  const label = el('label', { className: 'item' },
    el('input', {
      type: 'checkbox',
      checked: bought.includes(i),
      onchange: (e) => {
        bought = e.target.checked ? [...bought, i] : bought.filter((n) => n !== i);
        save('bought', bought);
        logPurchase(i, e.target.checked);
        label.classList.toggle('done', e.target.checked);
      },
    }),
    el('span', { className: 'grow' }, item.name, ...details.map((d) => el('span', { className: 'muted' }, d)),
      item.freezeFor?.length ? el('span', { className: 'tip' }, `Frys det, der skal bruges ${weekdays(item.freezeFor)}. Er varen optøet, må den ikke fryses igen.`) : null,
      item.stale ? el('span', { className: 'tip' }, `Holder måske ikke til ${weekdays([item.uses.at(-1)])}. Brug den først, eller køb lidt frisk tæt på.`) : null),
    el('span', { className: 'price' }, kr(item.price)));
  label.classList.toggle('done', bought.includes(i));
  if (!item.alternatives && !item.original) return label;
  const panel = alternativePanel(item, i);
  const button = el('button', { type: 'button', className: 'small', onclick: () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', !panel.hidden);
  } }, 'Udsolgt?');
  button.setAttribute('aria-expanded', false);
  button.setAttribute('aria-label', `Find alternativ til ${item.name}`);
  return el('div', { className: 'buy' }, label, button, panel);
}

const AISLE_ORDER = ['Frugt og grønt', 'Brød', 'Kød og fisk', 'Køl', 'Kolonial', 'Frost'];

// Husker, hvad der er krysset af som købt, så appen kan vise forbrug og besparelse over tid
function logPurchase(i, on) {
  const key = `${plan.made ?? 0}:${i}`;
  spent = spent.filter((e) => e.key !== key);
  const item = plan.shopping[i];
  if (on) spent.push({ key, date: localToday(), price: item.price, saved: item.saved ?? 0 });
  const cut = new Date(Date.now() - 400 * 864e5).toLocaleDateString('sv-SE');
  spent = spent.filter((e) => e.date >= cut);
  save('spent', spent);
  if (current === 'list') $('#money')?.replaceWith(moneySummary());
}

function weekStart(iso) {
  const d = new Date(`${iso}T12:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString('sv-SE');
}

function moneySummary() {
  const today = localToday();
  const sum = (from) => spent.filter((e) => e.date >= from).reduce((t, e) => ({ price: t.price + e.price, saved: t.saved + e.saved }), { price: 0, saved: 0 });
  const week = sum(weekStart(today));
  const month = sum(`${today.slice(0, 8)}01`);
  const planSaved = Math.round(plan.shopping.reduce((t, x) => t + (x.saved ?? 0), 0));
  const line = (name, t) => `${name}: købt for ca. ${kr(Math.round(t.price))}, sparet ca. ${kr(Math.round(t.saved))}`;
  return el('div', { className: 'summary', id: 'money' },
    el('strong', {}, planSaved ? `Tilbuddene i planen sparer dig ca. ${kr(planSaved)}` : 'Planen bruger ingen tilbud'),
    el('span', { className: 'muted' }, line('Denne uge', week)),
    el('span', { className: 'muted' }, line('Denne måned', month)),
    el('span', { className: 'muted' }, 'Tallene tæller de varer, du krydser af som købt. Besparelsen er i forhold til normalprisen og er et skøn.'));
}

function kitchenBlock() {
  if (!plan.kitchen?.length) return [];
  return [
    el('h2', {}, 'Fra dit køkken'),
    el('p', { className: 'muted' }, `Det skal du ikke købe: ${names(plan.kitchen.map((k) => k.text))}.`),
    plan.kitchenUsed ? el('p', { className: 'muted' }, 'Trukket fra Det har jeg allerede.') : el('button', {
      type: 'button', className: 'small',
      onclick: () => {
        for (const k of plan.kitchen) changeStock(k, -k.amount);
        plan.kitchenUsed = true;
        save('plan', plan);
        renderList();
      },
    }, 'Træk det fra, når maden er lavet'),
  ];
}

const keepText = (l) => (l.keeps >= 180 ? 'Holder længe i skabet.' : `Holder ca. ${l.keeps} ${l.keeps === 1 ? 'dag' : 'dage'} i køleskabet efter købet${l.freeze ? ', eller frys det.' : '.'}`);

function leftoverBlock() {
  if (!plan.leftovers?.length) return [];
  return [
    el('h2', {}, 'Til overs efter planen'),
    el('p', { className: 'muted' }, 'Pakkerne indeholder mere, end planen bruger. Brug resten i en anden ret, så intet går til spilde.'),
    ...plan.leftovers.map((l) => el('div', { className: 'item' }, el('span', { className: 'grow' }, `Ca. ${l.text}`,
      el('span', { className: 'muted' }, keepText(l)),
      l.ideas.length ? el('span', { className: 'tip' }, `Kan bruges i fx ${names(l.ideas)}`) : null))),
    plan.leftoversSaved ? el('p', { className: 'muted' }, 'Lagt i Det har jeg allerede.') : el('button', {
      type: 'button', className: 'small',
      onclick: () => {
        for (const l of plan.leftovers) changeStock(l, l.amount);
        plan.leftoversSaved = true;
        save('plan', plan);
        renderList();
      },
    }, 'Læg resterne i Det har jeg allerede'),
  ];
}

const storeName = (id) => (id ? storeOf(id)?.name ?? id : 'Uden tilbud');
const sumOf = (list) => Math.round(list.reduce((t, r) => t + r.item.price, 0));
const countText = (n) => `${n} ${n === 1 ? 'vare' : 'varer'}`;
const tripName = (date) => (date === localToday() ? 'i dag' : day(date));
// Varer uden tilbud købes i den butik, hvor man alligevel køber flest tilbud på turen
function placeRows(rows) {
  const count = new Map();
  for (const r of rows) if (r.item.storeId) count.set(r.item.storeId, (count.get(r.item.storeId) ?? 0) + 1);
  const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return rows.map((r) => ({ ...r, store: r.item.storeId ?? main }));
}
const storeIds = (list) => [...new Set(list.map((r) => r.store))].sort((a, b) => (a === null) - (b === null) || storeName(a).localeCompare(storeName(b), 'da'));
const offerCount = (list) => list.filter((r) => r.item.storeId).length;

// Kort overblik: hvor mange varer og hvor mange penge i hver butik
function tripOverview(trips, rows) {
  return el('div', { className: 'summary overview' },
    el('strong', {}, trips.length === 1 ? `Én indkøbstur${trips[0] ? ` ${tripName(trips[0])}` : ''}` : `${trips.length} indkøbsture`),
    ...trips.flatMap((date) => {
      const list = placeRows(rows.filter((r) => (r.item.buyOn ?? '') === date));
      return [
        ...(trips.length > 1 ? [el('span', { className: 'trip' }, date ? `Handl ${tripName(date)}` : 'Når det passer')] : []),
        ...storeIds(list).map((id) => {
          const mine = list.filter((r) => r.store === id);
          const deals = offerCount(mine);
          return el('span', { className: 'store-line' }, el('span', {}, storeName(id)),
            el('span', { className: 'muted' }, `${countText(mine.length)}${deals && deals < mine.length ? `, ${deals} på tilbud` : ''} · ca. ${kr(sumOf(mine))}`));
        }),
      ];
    }));
}

function renderList() {
  const box = $('#list');
  if (!plan) return box.replaceChildren(el('p', { className: 'muted' }, 'Lav en madplan først, så kommer indkøbslisten her.'));
  const rows = plan.shopping.map((item, i) => ({ item, i }));
  const trips = [...new Set(rows.map((r) => r.item.buyOn ?? ''))].sort();
  const aisle = (r) => r.item.aisle ?? 'Kolonial';
  // Pr. butik og derefter i den rækkefølge, man går rundt i butikken
  const groups = (list) => storeIds(list).flatMap((id) => {
    const mine = list.filter((r) => r.store === id);
    return [
      el('h3', { className: 'store' }, storeName(id), el('span', { className: 'muted' }, ` · ${countText(mine.length)} · ca. ${kr(sumOf(mine))}`)),
      ...(offerCount(mine) < mine.length ? [el('p', { className: 'muted' }, id
        ? 'Varer uden tilbud er lagt her, fordi du alligevel handler mest i denne butik. Deres priser er anslået.'
        : 'Ingen af varerne er på tilbud, så køb dem, hvor det passer dig. Priserne er anslået.')] : []),
      ...AISLE_ORDER.filter((a) => mine.some((r) => aisle(r) === a)).flatMap((a) => [
        el('h4', { className: 'aisle' }, a),
        ...mine.filter((r) => aisle(r) === a).map((r) => listRow(r.item, r.i, r.item.storeId ? [] : ['Normalpris, anslået'])),
      ]),
    ];
  });
  box.replaceChildren(
    tripOverview(trips, rows),
    el('p', { className: 'muted' }, 'Hvor længe varerne holder, er et skøn, så se altid på datoen. Vil du handle færre eller flere gange, så vælg det under Madplan, og lav planen igen.'),
    ...trips.flatMap((date) => [
      ...(trips.length > 1 && date ? [el('h2', {}, `Handl ${tripName(date)}`)] : []),
      ...groups(placeRows(rows.filter((r) => (r.item.buyOn ?? '') === date))),
    ]),
    el('h2', {}, `I alt ca. ${kr(plan.total)}`),
    moneySummary(),
    ...(plan.pantry.length ? [el('p', { className: 'muted' }, `Forventes at være i skabet: ${plan.pantry.join(', ')}`)] : []),
    ...kitchenBlock(),
    ...leftoverBlock());
}

// --- Det har jeg allerede ---
const unitText = (u) => (u === 'stk' ? 'stk.' : u);
const amountText = (n) => n.toLocaleString('da-DK', { maximumFractionDigits: 1 });

function changeStock({ itemId, id = itemId, name, unit }, delta) {
  const found = stock.find((s) => s.id === id);
  if (found) found.amount += delta;
  else if (delta > 0) stock.push({ id, name, unit, amount: delta });
  stock = stock.filter((s) => s.amount > 0.01).map((s) => ({ ...s, amount: Math.round(s.amount * 10) / 10 }));
  save('stock', stock);
  renderStock();
}

function renderStock() {
  $('#kitchen-count').textContent = stock.length ? `${stock.length} ${stock.length === 1 ? 'vare' : 'varer'}: ${stock.slice(0, 4).map((s) => s.name).join(', ')}${stock.length > 4 ? ' …' : ''}` : 'Intet skrevet endnu';
  $('#stock-list').replaceChildren(...stock.map((s) => {
    const input = el('input', {
      type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: amountText(s.amount).replace(',', '.'),
      onchange: () => {
        s.amount = Number(input.value) || 0;
        stock = stock.filter((x) => x.amount > 0);
        save('stock', stock);
        renderStock();
      },
    });
    input.setAttribute('aria-label', `Mængde ${s.name} i ${unitText(s.unit)}`);
    const remove = el('button', { type: 'button', className: 'small', onclick: () => changeStock(s, -s.amount) }, 'Fjern');
    remove.setAttribute('aria-label', `Fjern ${s.name}`);
    return el('div', { className: 'item stock-row' }, el('span', { className: 'grow' }, s.name), input, el('span', { className: 'muted' }, unitText(s.unit)), remove);
  }));
}

async function loadCatalog() {
  try {
    catalogList = await api('/api/catalog');
    $('#catalog-names').replaceChildren(...catalogList.map((c) => el('option', { value: c.name })));
  } catch { /* prøves igen næste gang */ }
}
const catalogItem = (name) => catalogList.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
$('#stock-name').addEventListener('input', () => {
  const c = catalogItem($('#stock-name').value);
  $('#stock-unit').textContent = c ? unitText(c.unit) : '';
  if (c && !$('#stock-amount').value) $('#stock-amount').value = c.pack;
});
$('#stock-add').addEventListener('submit', (e) => {
  e.preventDefault();
  const c = catalogItem($('#stock-name').value);
  if (!c) {
    $('#stock-error').textContent = catalogList.length ? 'Vælg en vare fra listen, der kommer frem, når du skriver.' : 'Varelisten kunne ikke hentes. Prøv igen, når der er forbindelse.';
    if (!catalogList.length) loadCatalog();
    return;
  }
  $('#stock-error').textContent = '';
  changeStock(c, Number($('#stock-amount').value));
  $('#stock-add').reset();
  $('#stock-unit').textContent = '';
  $('#stock-name').focus();
});

// --- Favoritter ---
function rateButtons(title, onChange = () => {}) {
  const make = (value, text) => {
    const btn = el('button', { type: 'button', className: 'small', onclick: () => {
      if (ratings[title] === value) delete ratings[title];
      else ratings[title] = value;
      save('ratings', ratings);
      for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', ratings[title] === Number(b.dataset.value));
      onChange();
    } }, text);
    btn.dataset.value = value;
    btn.setAttribute('aria-pressed', ratings[title] === value);
    return btn;
  };
  const box = el('div', { className: 'actions' }, make(1, '★ Favorit'), make(-1, 'Ikke igen'));
  return box;
}

const mealActions = (meal) => {
  const box = rateButtons(meal.title);
  box.prepend(el('button', { type: 'button', className: 'small', onclick: () => startCooking(meal) }, 'Start madlavning'));
  return box;
};

// --- Madlavning: ét trin ad gangen, skærmen holdes tændt, og tider kan sættes i gang ---
let cook = null; // { meal, step, opener }
let timers = []; // [{ id, label, end, done }]
let wakeLock = null;
let audio = null;
let tick = null;

async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (cook && document.visibilityState === 'visible') keepAwake(); });

function startCooking(meal) {
  cook = { meal, step: 0, opener: document.activeElement };
  $('#cook').hidden = false;
  document.body.style.overflow = 'hidden';
  for (const part of document.querySelectorAll('main, nav, header')) part.inert = true;
  keepAwake();
  renderCook();
  $('#cook-close').focus();
}

function stopCooking() {
  $('#cook').hidden = true;
  document.body.style.overflow = '';
  for (const part of document.querySelectorAll('main, nav, header')) part.inert = false;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  cook.opener?.focus?.();
  cook = null;
}

const clockText = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function beep() {
  try {
    const t = audio.currentTime;
    for (let n = 0; n < 3; n++) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.3, t + n * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n * 0.5 + 0.35);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + n * 0.5);
      osc.stop(t + n * 0.5 + 0.4);
    }
  } catch { /* lyd er ikke mulig */ }
  navigator.vibrate?.([300, 150, 300]);
}

function startTimer(label, minutes) {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume?.();
  timers.push({ id: Date.now(), label, end: Date.now() + minutes * 60000, done: false });
  tick ??= setInterval(updateTimers, 1000);
  renderCook();
}

function updateTimers() {
  for (const t of timers) {
    if (!t.done && Date.now() >= t.end) {
      t.done = true;
      beep();
      const toast = $('#toast');
      toast.replaceChildren(el('span', {}, `Tiden er gået: ${t.label}`), el('button', { type: 'button', onclick: () => { toast.hidden = true; } }, 'OK'));
      toast.hidden = false;
    }
  }
  for (const node of document.querySelectorAll('.timer [data-id]')) {
    const t = timers.find((x) => x.id === Number(node.dataset.id));
    if (t) node.textContent = t.done ? 'Tiden er gået' : clockText(t.end - Date.now());
  }
  if (!timers.length) { clearInterval(tick); tick = null; }
}

function renderCook() {
  if (!cook) return;
  const { meal, step } = cook;
  const steps = meal.steps;
  const text = steps[step];
  const time = /(\d+)(?:-(\d+))? min\./.exec(text);
  const label = `${meal.title}, trin ${step + 1}`;
  $('#cook').replaceChildren(el('div', {},
    el('div', { className: 'cook-head' },
      el('h2', { id: 'cook-title' }, meal.title),
      el('button', { type: 'button', className: 'small', id: 'cook-close', onclick: stopCooking }, 'Luk')),
    'wakeLock' in navigator ? null : el('p', { className: 'muted' }, 'Din telefon kan ikke holde skærmen tændt af sig selv. Rør skærmen en gang imellem, eller slå automatisk lås fra, mens du laver mad.'),
    ...timers.map((t) => el('div', { className: `timer${t.done ? ' done' : ''}` },
      el('span', {}, t.label),
      el('strong', {}, ''),
      el('button', { type: 'button', className: 'small', onclick: () => { timers = timers.filter((x) => x !== t); renderCook(); } }, t.done ? 'OK' : 'Stop'))),
    el('details', {}, el('summary', {}, el('h3', {}, 'Ingredienser')), el('ul', {}, ...meal.ingredients.map((i) => el('li', {}, i)))),
    el('p', { className: 'muted' }, `Trin ${step + 1} af ${steps.length}`),
    el('p', { className: 'cook-step', ariaLive: 'polite' }, text),
    time ? el('button', { type: 'button', className: 'secondary', style: 'height:56px', onclick: () => startTimer(label, Number(time[1])) },
      `Start timer på ${time[1]} min.${time[2] ? ` (tjek efter ${time[1]}, højst ${time[2]})` : ''}`) : null,
    el('div', { className: 'cook-nav' },
      el('button', { type: 'button', className: 'secondary', disabled: step === 0, onclick: () => { cook.step--; renderCook(); } }, 'Forrige'),
      el('button', { type: 'button', className: 'primary', onclick: () => { if (step === steps.length - 1) stopCooking(); else { cook.step++; renderCook(); } } }, step === steps.length - 1 ? 'Færdig' : 'Næste trin'))));
  // Nedtællingerne får deres id her, så de kan opdateres hvert sekund
  [...document.querySelectorAll('.timer strong')].forEach((node, n) => { node.dataset.id = timers[n].id; });
  updateTimers();
}
document.addEventListener('keydown', (e) => {
  if (!cook) return;
  if (e.key === 'Escape') stopCooking();
  else if (e.key === 'ArrowRight' && cook.step < cook.meal.steps.length - 1 && !e.target.matches('input, textarea, select')) { cook.step++; renderCook(); }
  else if (e.key === 'ArrowLeft' && cook.step > 0 && !e.target.matches('input, textarea, select')) { cook.step--; renderCook(); }
});

const views = ['stores', 'offers', 'dishes', 'plan', 'easy', 'list'];
let current = 'stores';

// Skjult på sidste trin, og på Madplan indtil der er en plan at gå videre med
function updateNext() {
  $('#next').hidden = current === 'list' || (current === 'plan' && !plan) || (current === 'easy' && !plan?.easy);
  $('#next').disabled = !selected.length;
}
$('#next').addEventListener('click', () => show(current === 'plan' ? 'list' : views[views.indexOf(current) + 1])); // Meget let er en genvej ved siden af

const dage = (n) => (n === 1 ? '1 dag' : `${n} dage`);
const pickedDays = (type) => picks.filter((p) => p.type === type).reduce((s, p) => s + p.days, 0);

let clearedPicks = null; // de sidst nulstillede retter, så man kan fortryde
function setPick(dish, days) {
  clearedPicks = null;
  if (days < 1) picks = picks.filter((p) => p.title !== dish.title);
  else if (picks.some((p) => p.title === dish.title)) picks = picks.map((p) => (p.title === dish.title ? { ...p, days } : p));
  else picks = [...picks, { title: dish.title, type: dish.type, days }];
  const box = form.querySelector(`[name=meals][value="${dish.type}"]`);
  if (days > 0 && box && !box.checked) {
    box.checked = true;
    save('form', readInput());
  }
  save('picks', picks);
  renderPicks();
}

// Rydder kun valget. Den nuværende madplan og indkøbsliste bliver, til der laves en ny
function resetPicks() {
  [picks, clearedPicks] = picks.length ? [[], picks] : [clearedPicks ?? [], null];
  save('picks', picks);
  if (current === 'dishes') renderDishes();
  else renderPicks();
}
$('#reset-picks').addEventListener('click', resetPicks);
$('#reset-picks-plan').addEventListener('click', resetPicks);

function stepper(dish) {
  const days = picks.find((p) => p.title === dish.title)?.days ?? 0;
  const full = pickedDays(dish.type) >= Number(form.days.value);
  if (!days) {
    return el('div', { className: 'stepper' },
      el('button', { type: 'button', disabled: full, onclick: () => setPick(dish, 1) }, full ? 'Alle dage er fyldt' : 'Vælg'));
  }
  const less = el('button', { type: 'button', onclick: () => setPick(dish, days - 1) }, '−');
  less.setAttribute('aria-label', `Færre dage med ${dish.title}`);
  const more = el('button', { type: 'button', disabled: full, onclick: () => setPick(dish, days + 1) }, '+');
  more.setAttribute('aria-label', `Flere dage med ${dish.title}`);
  return el('div', { className: 'stepper' }, less, el('span', {}, dage(days)), more, ...(days > 1 ? [el('span', { className: 'cook-note muted' }, cookNote(dish, days))] : []));
}

// Fortæller, hvor mange gange retten skal laves, når den er valgt til flere dage
function cookNote(dish, days) {
  const keeps = dish.keeps ?? dishes.find((d) => d.title === dish.title)?.keeps;
  if (!keeps) return '';
  if (keeps.days === 1) return 'Laves frisk hver dag, men købes ind samlet.';
  if (keeps.freeze || days <= keeps.days) return `Laves én gang til alle ${days} dage${days > keeps.days ? ', og resten fryses' : ''}.`;
  return `Holder ${keeps.days} dage, så den laves ${Math.ceil(days / keeps.days)} gange.`;
}

// Opdaterer kun knapperne, så åbne opskrifter og rulleposition bevares
function renderPicks() {
  const total = Number(form.days.value);
  $('#dish-count').textContent = [...new Set(new FormData(form).getAll('meals'))]
    .map((type) => `${type[0].toUpperCase()}${type.slice(1)}: ${pickedDays(type)} af ${dage(total)} valgt`).join(' · ');
  for (const card of document.querySelectorAll('#dishes .dish')) {
    card.classList.toggle('picked', picks.some((p) => p.title === card.dish.title));
    card.querySelector('.stepper').replaceWith(stepper(card.dish));
  }
  $('#reset-picks').hidden = !picks.length && !clearedPicks;
  $('#reset-picks').textContent = picks.length ? 'Nulstil retter' : 'Fortryd nulstilling';
  $('#picks').hidden = !picks.length;
  $('#pick-list').replaceChildren(...picks.map((p) => el('div', { className: 'item' },
    el('span', { className: 'grow' }, p.title, el('span', { className: 'muted' }, p.type)), stepper(p))));
}

const MEAL_TYPES = ['morgenmad', 'frokost', 'aftensmad'];
const TYPE_NAMES = { alle: 'Alle', morgenmad: 'Morgenmad', frokost: 'Frokost', aftensmad: 'Aftensmad' };
let dishType = load('dishType', 'alle');
if (!TYPE_NAMES[dishType]) dishType = 'alle';

function renderTypes(list) {
  const count = (type) => (type === 'alle' ? list.length : list.filter((d) => d.type === type).length);
  $('#dish-types').querySelectorAll('button').forEach((b) => b.remove());
  $('#dish-types').append(...Object.keys(TYPE_NAMES).map((type) => {
    const btn = el('button', { type: 'button', onclick: () => {
      dishType = type;
      save('dishType', type);
      renderDishes();
      $(`#dish-types [data-type="${type}"]`)?.focus();
    } }, `${TYPE_NAMES[type]} (${count(type)})`);
    btn.dataset.type = type;
    btn.setAttribute('aria-pressed', dishType === type);
    return btn;
  }));
}

function renderDishes() {
  const words = $('#search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const onlyProtein = $('#protein-dishes').checked;
  const onlyFavorites = $('#fav-dishes').checked;
  const matching = dishes.filter((d) => (!onlyFavorites || ratings[d.title] === 1) && (!cuisines.length || !d.cuisines.length || d.cuisines.some((c) => cuisines.includes(c))) && (!onlyProtein || d.highProtein) && ($('#all-dishes').checked || form.organic.checked || words.length || d.offerShare >= 0.5 || picks.some((p) => p.title === d.title))
    && words.every((w) => `${d.title} ${d.ingredients.join(' ')}`.toLowerCase().includes(w)));
  renderTypes(matching);
  const shown = matching.filter((d) => dishType === 'alle' || d.type === dishType);
  // Den valgte sortering; retter, man har sagt nej til, kommer altid sidst
  const sort = $('#dish-sort').value;
  const by = {
    best: (a, b) => (ratings[b.title] ?? 0) - (ratings[a.title] ?? 0) || (onlyProtein ? b.protein - a.protein : 0),
    price: (a, b) => a.price - b.price,
    time: (a, b) => a.minutes - b.minutes,
    protein: (a, b) => b.protein - a.protein,
    'kcal-low': (a, b) => a.kcal - b.kcal,
    'kcal-high': (a, b) => b.kcal - a.kcal,
    kitchen: (a, b) => (b.fromKitchen?.length ?? 0) - (a.fromKitchen?.length ?? 0),
    name: (a, b) => a.title.localeCompare(b.title, 'da'),
  }[sort] ?? (() => 0);
  shown.sort((a, b) => (ratings[a.title] === -1) - (ratings[b.title] === -1) || by(a, b));
  const cards = shown.map((d) => {
    const card = el('div', { className: 'dish' },
      el('details', {},
        el('summary', {}, el('h3', {}, d.title),
          el('span', { className: 'muted' }, `${[d.type, ...d.cuisines.map((c) => cuisineNames[c])].join(' · ')} · ${d.minutes} min. · ca. ${d.kcal} kcal og ${d.protein} g protein pr. person · ${d.offers.length} af ${d.itemCount} varer på tilbud · ca. ${kr(d.price)}`),
          el('span', { className: 'muted' }, d.offers.map((o) => `${o.name} (${storeOf(o.storeId)?.name ?? o.storeId})`).join(', ')),
          d.fromKitchen?.length ? el('span', { className: 'tip' }, `Bruger fra dit køkken: ${names(d.fromKitchen)}`) : null,
          ratings[d.title] === -1 ? el('span', { className: 'muted' }, 'Du har sagt nej tak. Retten foreslås ikke i madplaner.') : null),
        el('button', { type: 'button', className: 'small', onclick: () => startCooking(d) }, 'Start madlavning'),
        el('strong', {}, 'Ingredienser til én dag'),
        el('ul', {}, ...d.ingredients.map((i) => el('li', {}, i))),
        el('strong', {}, 'Sådan gør du'),
        el('ol', {}, ...d.steps.map((s) => el('li', {}, s)))),
      el('div', { className: 'stepper' }),
      rateButtons(d.title, () => card.classList.toggle('disliked', ratings[d.title] === -1)));
    card.classList.toggle('disliked', ratings[d.title] === -1);
    card.dish = d;
    return card;
  });
  // Under "Alle" deles retterne op i morgenmad, frokost og aftensmad
  $('#dishes').replaceChildren(...(dishType !== 'alle' ? cards : MEAL_TYPES.flatMap((type) => {
    const group = cards.filter((c) => c.dish.type === type);
    return group.length ? [el('h2', {}, `${TYPE_NAMES[type]} (${group.length})`), ...group] : [];
  })));
  if (!shown.length) $('#dishes').replaceChildren(el('p', { className: 'muted' }, dishType !== 'alle' && !$('#all-dishes').checked && !words.length
    ? `Ingen ${{ morgenmad: 'morgenmadsretter', frokost: 'frokostretter', aftensmad: 'aftensretter' }[dishType]} har mange varer på tilbud lige nu. Sæt flueben i Vis også retter med få tilbud for at se dem alle.`
    : 'Ingen retter passer. Prøv en anden søgning, flere køkkener, flere butikker eller færre fravalg.'));
  renderPicks();
}
$('#offer-search').addEventListener('input', renderOffers);
$('#recipe-offers').addEventListener('change', renderOffers);
$('#search').addEventListener('input', renderDishes);
$('#dish-sort').value = load('dishSort', 'best');
$('#dish-sort').addEventListener('change', (e) => { save('dishSort', e.target.value); renderDishes(); });
$('#all-dishes').addEventListener('change', renderDishes);
$('#fav-dishes').addEventListener('change', renderDishes);
// Samme valg to steder: i retlisten og i madplanen
$('#protein-dishes').addEventListener('change', (e) => { form.highProtein.checked = e.target.checked; renderDishes(); });


// Samme knapper under Retter og Madplan
function renderCuisines() {
  for (const box of document.querySelectorAll('.cuisines')) {
    box.hidden = false;
    box.querySelectorAll('button').forEach((b) => b.remove());
    box.append(...Object.entries(cuisineNames).map(([id, name]) => {
      const btn = el('button', {
        type: 'button',
        onclick: () => {
          cuisines = cuisines.includes(id) ? cuisines.filter((c) => c !== id) : [...cuisines, id];
          save('cuisines', cuisines);
          for (const b of document.querySelectorAll(`.cuisines [data-id="${id}"]`)) b.setAttribute('aria-pressed', cuisines.includes(id));
          if (current === 'dishes') renderDishes();
        },
      }, name);
      btn.dataset.id = id;
      btn.setAttribute('aria-pressed', cuisines.includes(id));
      return btn;
    }));
  }
}

let dishRequest = 0;
async function loadDishes() {
  const id = ++dishRequest;
  const input = readInput();
  $('#dish-info').textContent = input.organic ? `Økologisk er valgt, så kun økologiske tilbud tæller. Der er få af dem, så alle retter vises med flest økologiske tilbud først. Varer uden tilbud er regnet til almindelig normalpris, så økologisk bliver dyrere. Til ${input.people} ${input.people === 1 ? 'person' : 'personer'}. Antal, dage og fravalg ændres under Madplan.` : `Retter, hvor tilbud dækker mindst halvdelen af varernes værdi, til ${input.people} ${input.people === 1 ? 'person' : 'personer'} fra ${input.startDate ? short(input.startDate) : 'første dag'}. Prisen er for hele pakker, hvis retten laves alene. Antal, dage og fravalg ændres under Madplan.`;
  try {
    const list = await api('/api/recipes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...input, meals: MEAL_TYPES, picks: [] }),
    });
    if (id !== dishRequest) return;
    dishes = list;
    renderDishes();
  } catch (err) {
    if (id !== dishRequest) return;
    dishes = [];
    $('#dishes').replaceChildren(el('p', { className: 'error' }, err.message));
    renderPicks();
  }
}

function show(view) {
  current = view;
  updateNext();
  for (const btn of document.querySelectorAll('nav button')) {
    const active = btn.dataset.view === view;
    if (active) {
      btn.setAttribute('aria-current', 'page');
      $('#heading').textContent = btn.textContent;
    } else btn.removeAttribute('aria-current');
    $(`#view-${btn.dataset.view}`).hidden = !active;
  }
  if (view === 'stores' && loadedBefore && Date.now() - loadedAt > 5000) refresh();
  if (view === 'offers') renderOffers();
  if (view === 'dishes') loadDishes();
  if (view === 'plan') renderPicks();
  if (view === 'easy') openEasy();
  if (view === 'list') renderList();
  scrollTo(0, 0);
}
$('nav').addEventListener('click', (e) => { const btn = e.target.closest('button[data-view]'); if (btn) show(btn.dataset.view); });

const form = $('#form');
function readInput() {
  const f = new FormData(form);
  return {
    storeIds: selected,
    startDate: f.get('startDate'),
    days: Number(f.get('days')),
    people: Number(f.get('people')),
    budget: f.get('budget') ? Number(f.get('budget')) : null,
    meals: f.getAll('meals'),
    avoid: f.get('avoid').trim(),
    wishes: f.get('wishes').trim(),
    diets: f.getAll('diets'),
    maxMinutes: f.get('maxMinutes') ? Number(f.get('maxMinutes')) : null,
    useAi: form.useAi.checked,
    picks: picks.map(({ title, days }) => ({ title, days })),
    fill: form.fill.checked,
    trips: form.trips.value,
    have: stock.map(({ id, amount }) => ({ id, amount })),
    likes: Object.keys(ratings).filter((t) => ratings[t] === 1),
    dislikes: Object.keys(ratings).filter((t) => ratings[t] === -1),
    highProtein: form.highProtein.checked,
    organic: form.organic.checked,
    cuisines,
  };
}
form.days.addEventListener('input', renderPicks);
form.highProtein.addEventListener('change', () => { $('#protein-dishes').checked = form.highProtein.checked; });
// Vegetarisk og økologisk ændrer, hvilke retter og tilbud der kan bruges, så listen hentes igen
const vegBox = form.querySelector('[name=diets][value=vegetarisk]');
$('#veg-dishes').addEventListener('change', (e) => { vegBox.checked = e.target.checked; save('form', readInput()); loadDishes(); });
$('#organic-dishes').addEventListener('change', (e) => { form.organic.checked = e.target.checked; save('form', readInput()); loadDishes(); });
vegBox.addEventListener('change', (e) => { $('#veg-dishes').checked = e.target.checked; });
form.organic.addEventListener('change', (e) => { $('#organic-dishes').checked = e.target.checked; });
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = readInput();
  save('form', input);
  makePlan(input, $('#status'), 'Madplanen er klar. Tryk på en ret for at se opskriften, eller lav en ny plan for at få andre forslag.');
});
const easyInput = () => ({ ...readInput(), days: Number($('#easy-days').value), meals: ['aftensmad'], picks: [], useAi: false, easy: true });
const easyButton = () => { $('#easy-go').textContent = $('#easy-dish').value ? 'Lav planen med retten' : 'Find en meget let ret'; };
let easyRequest = 0;
// Listen følger butikker, personer, dage og fravalg, så prisen passer og kun mulige retter vises
async function loadEasy() {
  const id = ++easyRequest;
  if (!selected.length) return;
  try {
    const list = await api('/api/recipes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(easyInput()) });
    if (id !== easyRequest) return;
    const select = $('#easy-dish');
    const chosen = select.value;
    select.replaceChildren(el('option', { value: '' }, 'Vælg for mig'),
      ...list.map((d) => el('option', { value: d.title }, `${d.title} · ca. ${kr(Math.round(d.price))} · ${d.offers.length} på tilbud`)));
    select.value = list.some((d) => d.title === chosen) ? chosen : '';
    easyButton();
    renderEasyDeals(list);
  } catch { /* Uden forbindelse beholdes den liste, der allerede er vist */ }
}
// De tre retter med mest på tilbud lige nu
function renderEasyDeals(list) {
  const portions = Number($('#easy-people').value || 1) * Number($('#easy-days').value || 1);
  const best = list.filter((d) => d.offers.length && d.offerShare >= 0.3).slice(0, 3);
  $('#easy-deals').replaceChildren(...(best.length ? [
    el('h2', {}, 'Bedst på tilbud lige nu'),
    ...best.map((d) => el('div', { className: 'dish' },
      el('h3', {}, d.title),
      el('span', { className: 'muted' }, `Ca. ${kr(Math.round(d.price / portions))} pr. portion · ${kr(Math.round(d.price))} i alt · ${d.offers.length} af ${d.itemCount} varer på tilbud`),
      el('span', { className: 'tip' }, `På tilbud: ${names(d.offers.map((o) => `${o.name} (${storeOf(o.storeId)?.name ?? o.storeId})`))}`),
      el('button', { type: 'button', className: 'small', onclick: () => {
        $('#easy-dish').value = d.title;
        easyButton();
        $('#easy-go').scrollIntoView({ block: 'center' });
        $('#easy-go').focus();
      } }, 'Vælg denne ret'))),
  ] : []));
}
$('#easy-days').addEventListener('change', loadEasy);
$('#easy-dish').addEventListener('change', easyButton);
// Personer og dato er de samme som under Madplan
function openEasy() {
  $('#easy-people').value = form.people.value;
  $('#easy-date').min = form.startDate.min;
  $('#easy-date').value = form.startDate.value;
  const chosen = [
    ...[...form.querySelectorAll('[name=diets]:checked')].map((box) => box.parentElement.textContent.trim().toLowerCase()),
    form.avoid.value.trim() && `ikke ${form.avoid.value.trim()}`,
    form.maxMinutes.value && `højst ${form.maxMinutes.value} min.`,
    form.budget.value && `budget ${form.budget.value} kr.`,
    form.highProtein.checked && 'proteinrigt',
    ...cuisines.map((c) => cuisineNames[c]?.toLowerCase()),
  ].filter(Boolean);
  $('#easy-kitchen').textContent = stock.length ? `Appen bruger gerne det, du har i køkkenet (${stock.length} ${stock.length === 1 ? 'vare' : 'varer'}). Det ændrer du under Madplan.` : '';
  $('#easy-note').textContent = chosen.length ? `Valgt under Madplan: ${chosen.join(', ')}.` : 'Allergier og andre fravalg sættes under Madplan.';
  loadEasy();
}
for (const [id, name] of [['#easy-people', 'people'], ['#easy-date', 'startDate']]) {
  $(id).addEventListener('change', () => {
    if (!$(id).checkValidity()) return;
    form[name].value = $(id).value;
    loadEasy();
  });
}
$('#easy').addEventListener('submit', async (e) => {
  e.preventDefault();
  form.people.value = $('#easy-people').value;
  form.startDate.value = $('#easy-date').value;
  save('form', readInput());
  const title = $('#easy-dish').value;
  const input = easyInput();
  if (title) input.picks = [{ title, days: input.days }];
  if (await makePlan(input, $('#easy-status'), title ? `${title} er klar længere nede.` : 'Retten er klar længere nede. Tryk igen for at få et andet forslag.')) $('#easy-plan').scrollIntoView();
});

async function makePlan(input, status, done) {
  input.recent = recent;
  $('#status').textContent = $('#easy-status').textContent = '';
  status.className = '';
  status.textContent = input.useAi ? 'Laver din madplan. Det kan tage et par minutter, så lad appen være åben.' : 'Laver din madplan.';
  $('#submit').disabled = $('#easy-go').disabled = true;
  try {
    plan = await api('/api/plan', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    });
    plan.made = Date.now();
    plan.input = { ...input, recent: [] };
    bought = [];
    save('plan', plan);
    recent = [...plan.days.flatMap((d) => d.meals.filter((m) => !m.leftover).map((m) => m.title)), ...recent].slice(0, 60);
    save('recent', recent);
    save('bought', bought);
    renderPlan();
    updateNext();
    status.textContent = done;
    return true;
  } catch (err) {
    status.className = 'error';
    status.textContent = err.message;
    return false;
  } finally {
    $('#submit').disabled = $('#easy-go').disabled = false;
  }
}

const now = new Date();
const today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
form.startDate.min = today;
form.startDate.value = today;
const last = load('form', null);
if (last) {
  for (const name of ['days', 'people', 'budget', 'avoid', 'wishes', 'maxMinutes']) form[name].value = last[name] ?? '';
  for (const box of form.querySelectorAll('[name=meals]')) box.checked = last.meals.includes(box.value);
  form.fill.checked = last.fill ?? true;
  form.trips.value = last.trips ?? (last.fewTrips ? 'few' : 'one');
  form.highProtein.checked = $('#protein-dishes').checked = last.highProtein ?? false;
  form.organic.checked = $('#organic-dishes').checked = last.organic ?? false;
  for (const box of form.querySelectorAll('[name=diets]')) box.checked = last.diets?.includes(box.value) ?? false;
  $('#veg-dishes').checked = form.querySelector('[name=diets][value=vegetarisk]').checked;
}

form.useAi.addEventListener('change', () => { $('#wishes').hidden = !form.useAi.checked; });
renderStock();
loadCatalog();

let loadedAt = 0;
let loadedBefore = false;
let version = null;
let timer = null;
async function loadStores() {
  const data = await api('/api/stores');
  const saved = offline;
  loadedAt = Date.now();
  stores = data.stores;
  if (!Object.keys(cuisineNames).length) {
    cuisineNames = data.cuisines;
    cuisines = cuisines.filter((c) => cuisineNames[c]);
    renderCuisines();
  }
  $('#ai').hidden = !data.aiAvailable;
  if (data.pushAvailable === false) {
    // På GitHub hentes alle butikkers aviser automatisk, og der sendes ingen beskeder
    $('#push').hidden = true;
    $('#push').previousElementSibling.hidden = true;
    $('#view-stores > p.muted').textContent = 'Vælg de butikker, du vil handle i. Tilbuddene opdateres automatisk flere gange om dagen.';
  }
  const note = saved ? (local ? 'Ingen forbindelse. Du ser de tilbud, der sidst blev gemt.' : 'Ingen forbindelse til computeren. Du ser det, der sidst blev gemt.') : data.isExampleData ? 'Eksempeldata: tilbud og priser er opdigtede.' : data.warning;
  $('#example').hidden = !note;
  $('#example').textContent = note ?? '';
  $('#source').textContent = data.sources?.length
    ? `Data fra ${data.sources.map((s) => `${s.name} (hentet ${new Date(s.updatedAt).toLocaleString('da-DK', { dateStyle: 'medium', timeStyle: 'short' })})`).join(', ')}. Butikkens egen avis gælder altid, og nogle priser kan kræve medlemskab.` : '';
  // En ny enhed overtager det valg, der allerede er gemt på computeren
  selected = (selected ?? data.selected ?? stores.map((s) => s.id)).filter(storeOf);
  save('stores', selected);
  renderStores();
  updateNext();
  if (!loadedBefore) sendSelection(0);
  loadedBefore = true;
  // Genindlæs kun listerne, når der faktisk er nye tilbud, så man ikke mister sin plads
  const newVersion = JSON.stringify([localToday(), stores.map((s) => [s.id, s.offerCount, s.leaflet?.from])]);
  if (version && version !== newVersion) {
    offerCache = {};
    if (current === 'offers') renderOffers();
    if (current === 'dishes') loadDishes();
    if (current === 'easy') loadEasy();
    renderPlan();
  }
  // Første gang kendes aviserne først nu, så planen tjekkes for nye tilbud
  if (!version) renderPlan();
  version = newVersion;
  clearTimeout(timer);
  const busy = data.loading || stores.some((s) => ['i gang', 'venter'].includes(s.status?.state));
  timer = setTimeout(refresh, busy ? (current === 'stores' ? 5000 : 20000) : saved ? 20000 : 30 * 60e3);
}
function refresh() {
  loadStores().catch(() => { clearTimeout(timer); timer = setTimeout(refresh, 60000); });
}
// Åbnes appen igen på telefonen, tjekkes der for nye tilbud
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - loadedAt > 5 * 60e3) refresh();
});

renderPlan();
try {
  await loadStores();
} catch (err) {
  $('#stores').replaceChildren(el('p', { className: 'error' }, err.message));
}

// Offline og notifikationer virker kun på en sikker adresse (https eller computeren selv)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Et tryk på en notifikation åbner den rigtige side
const openHash = () => { if (views.includes(location.hash.slice(1))) show(location.hash.slice(1)); };
addEventListener('hashchange', openHash);
openHash();

const pushPrefs = () => ({ leaflets: $('#push-leaflets').checked, deals: $('#push-deals').checked });
const pushStatus = (text, error = false) => { $('#push-status').className = error ? 'error' : 'muted'; $('#push-status').textContent = text; };
const toBytes = (base64) => Uint8Array.from(atob(base64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function savePush(test = false) {
  const prefs = pushPrefs();
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!prefs.leaflets && !prefs.deals) {
    if (subscription) {
      await api('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: subscription.endpoint }) });
      await subscription.unsubscribe();
    }
    save('push', prefs);
    $('#push-test').hidden = true;
    return pushStatus('Notifikationer er slået fra.');
  }
  // iPhone kræver, at spørgsmålet kommer direkte efter et tryk
  if (await Notification.requestPermission() !== 'granted') {
    throw new Error('Du har ikke givet lov til notifikationer. Slå dem til i Indstillinger > Notifikationer > Studiemad.');
  }
  if (!subscription) {
    const { publicKey } = await api('/api/push');
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
  }
  await api(`/api/push${test ? '?test=1' : ''}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: subscription.toJSON(), prefs }),
  });
  save('push', prefs);
  $('#push-test').hidden = false;
  pushStatus(test ? 'Testbeskeden er sendt. Den kommer om et øjeblik.' : 'Notifikationer er slået til.');
}

function setupPush() {
  const boxes = [$('#push-leaflets'), $('#push-deals')];
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
    boxes.forEach((b) => { b.disabled = true; });
    return pushStatus('Notifikationer virker kun, når du åbner Studiemad fra ikonet på hjemmeskærmen på din iPhone, og ikonet er lavet fra adressen, der begynder med https.');
  }
  const showSaved = () => {
    const prefs = Notification.permission === 'granted' ? load('push', {}) : {};
    boxes[0].checked = prefs.leaflets ?? false;
    boxes[1].checked = prefs.deals ?? false;
    $('#push-test').hidden = !(prefs.leaflets || prefs.deals);
  };
  showSaved();
  const run = (test) => savePush(test).catch((err) => { showSaved(); pushStatus(err.message, true); });
  boxes.forEach((b) => b.addEventListener('change', () => run(false)));
  $('#push-test').addEventListener('click', () => run(true));
}
setupPush();
