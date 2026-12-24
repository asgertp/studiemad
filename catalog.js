// id | navn | enhed | pakkestørrelse | anslået normalpris | mærker | tilbudsnavn (regex) | gram pr. stk.
// I tilbudsnavnet betyder ~ "eller". Enhed "-" er basisvarer, som forventes at være i skabet.
const rows = `
hakketokse|hakket oksekød|g|500|50|okse|^hakket (dansk )?okse
hakketsvin|hakket grisekød|g|500|35|svin|^hakket (dansk )?(gris~svin)(?!.*kalv)
kalvflæsk|hakket kalv og flæsk|g|500|45|svin okse|^hakket (kalv~gris.*kalv)
hakketkylling|hakket kyllingekød|g|500|45|fjerkræ|^hakket (kylling~kalkun)
kyllingebryst|kyllingebryst|g|700|75|fjerkræ|^kyllinge?(bryst~inderfilet)
kyllingelår|kyllingelår|g|1000|50|fjerkræ|^kyllingelår
helkylling|hel kylling|g|1400|70|fjerkræ|^hel ((dansk~fersk~økologisk~fritgående) )*kylling
kalkun|kalkunbryst|g|500|60|fjerkræ|^kalkunbryst
mørbrad|svinemørbrad|g|500|60|svin|^(svine~grise)?mørbrad(?!.*(okse~kalv))
koteletter|nakkekoteletter|g|800|65|svin|kotelet
flanksteak|flanksteak|g|600|120|okse|^flanksteak
oksetern|oksetern|g|600|85|okse|^(oksetern~oksekød i tern)
medister|medisterpølse|g|800|55|svin gluten|^(jule)?medister
flæsk|stegeflæsk i skiver|g|500|45|svin|^(stegeflæsk~svinebryst i skiver)
bacon|bacon|g|200|22|svin|^bacon
skinke|kogt skinke|g|150|18|svin|^(kogt )?skinke$
pølser|grillpølser (svin)|g|400|35|svin mælk|^grillpølser
chorizo|chorizo|g|200|28|svin mælk|^chorizo
laks|laksefilet|g|400|80|fisk|^lakse?(filet~stykke~portion~side)
torsk|torskefilet|g|400|60|fisk|^torske?(filet~loin)
rejer|pillede rejer|g|300|60|skaldyr|^rejer
tun|tun i vand|g|120|14|fisk|^tun$
makrel|makrel i tomat|g|125|14|fisk|^makrel
æg|æg|stk|10|28|æg|^(skrabe~økologiske ~frilands~hverdags)?æg$
smør|smør|g|200|25|mælk|^smør$
mælk|mælk|ml|1000|12|mælk|^(let~skummet~sød~mini)?mælk$
fløde|madlavningsfløde|ml|250|10|mælk|^(madlavnings~piske)fløde
cremefraiche|cremefraiche|ml|500|18|mælk|^(cr[eèé]me ?)?fra[iî]che
feta|feta|g|200|20|mælk ost|^feta$
mozzarella|revet mozzarella|g|400|36|mælk ost|^revet mozzarella
hårdost|revet hård ost|g|100|22|mælk ost æg|^(parmesan~revet hård)
skyr|skyr naturel|g|1000|27|mælk|^skyr$
hytteost|hytteost|g|250|14|mælk ost|^hytteost
skiveost|skiveost|g|400|40|mælk ost|^skiveost
halloumi|halloumi|g|200|28|mælk ost|^halloumi
yoghurt|yoghurt naturel|g|1000|16|mælk|^yoghurt
flødeost|flødeost|g|200|18|mælk ost|^flødeost$
gulerødder|gulerødder|g|1000|12||^(?<!ærter og )gulerødder|80
løg|løg|g|1000|12||^(rød)?løg$|100
hvidløg|hvidløg|fed|10|5||^hvidløg
kartofler|kartofler|g|2000|20||^(?!søde)[a-zæøå]*kartofler
sødkartofler|søde kartofler|g|1000|22||^søde kartofler
broccoli|broccoli|g|500|15||^broccoli
blomkål|blomkål|stk|1|20||^blomkål
porrer|porrer|g|500|18||^porrer|150
champignon|champignon|g|400|22||^champignon
peberfrugt|peberfrugt|stk|3|20||^(rød ~røde ~snack)?peberfrugt
squash|squash|stk|2|16||^squash
spinat|frisk spinat|g|200|18||^(helbladet )?spinat
spidskål|spidskål|stk|1|15||^spidskål
hvidkål|hvidkål|stk|1|15||^hvidkål
cherrytomater|cherrytomater|g|500|25||^(cherry~snack)tomater
tomater|tomater|g|500|15||^tomater|80
agurk|agurk|stk|1|10||^agurk
salat|hovedsalat|stk|1|12||^(hoved~hjerte~iceberg)salat
rødbeder|rødbeder|g|1000|15||^rødbeder
ærter|frosne ærter|g|500|14||^(frosne )?ærter(?! og gulerødder)
bønner|frosne grønne bønner|g|500|14||^(frosne )?grønne bønner
majs|majs på dåse|g|285|8||^majs$
wokgrønt|frosne wokgrøntsager|g|750|22||^wokgrønt
aubergine|aubergine|stk|1|12||^aubergine
citron|citron|stk|1|4||^citron(er)?$
lime|lime|stk|1|4||^limes?$
ingefær|frisk ingefær|g|100|6||^(frisk )?ingefær
persille|persille|bundt|1|10||^persille
forårsløg|forårsløg|bundt|1|8||^forårsløg
selleri|knoldselleri|g|700|15|selleri|^(knold)?selleri
pastinak|pastinakker|g|500|14||^pastinak
græskar|hokkaidogræskar|stk|1|20||^(hokkaido[a-zæøå]*~græskar)(?![a-zæøå])(?!.*brød)
avocado|avocado|stk|2|18||^avocado
æbler|æbler|stk|6|16||^æbler
bananer|bananer|stk|5|12||^bananer
bær|frosne bær|g|500|25||^frosne bær
pasta|pasta|g|500|12|gluten|^(fuldkorns~frisk )?pasta$
spaghetti|spaghetti|g|500|10|gluten|^spaghetti
lasagneplader|lasagneplader|g|500|15|gluten|^lasagneplader
ris|ris|g|1000|22||^(jasmin~basmati~fuldkorns~langkornede ~parboiled ~løse )?ris$
grødris|grødris|g|1000|14||^grødris
bulgur|bulgur|g|500|14|gluten|^bulgur
couscous|couscous|g|500|14|gluten|^couscous
nudler|nudler|g|400|14|gluten æg|^(æg~ægge~hvede~wok)?nudler$
gnocchi|gnocchi|g|500|18|gluten æg|^gnocchi
flåede|hakkede tomater på dåse|g|400|7||^hakkede tomater
tomatpuré|tomatpuré|g|140|6||^tomatpur
kokosmælk|kokosmælk|ml|400|12||^kokosmælk
linser|røde linser|g|500|18||^røde linser
kikærter|kikærter på dåse|g|400|7||^kikærter
kidneybønner|kidneybønner på dåse|g|400|7||^kidneybønner
sortebønner|sorte bønner på dåse|g|400|8||^sorte bønner
hvidebønner|hvide bønner på dåse|g|400|8||^hvide bønner
tortillas|tortillas|stk|8|18|gluten|^tortillas
rugbrød|rugbrød|g|1000|22|gluten|^[a-zæøå]*rugbrød
brød|groft brød|g|500|22|gluten|^(groft ~femkorns~skagens~fuldkorns)brød$
burgerboller|burgerboller|stk|4|15|gluten sesam mælk æg|^burgerboller
pitabrød|pitabrød|stk|6|14|gluten|^pitabrød
pizzadej|pizzadej|g|400|18|gluten|^pizzadej
soja|sojasauce|ml|150|14|soja gluten|^soja
karrypasta|rød karrypasta|g|110|18|skaldyr|^rød karrypasta
pesto|grøn pesto|g|190|20|mælk ost nødder|^(grøn )?pesto$
peanutbutter|peanutbutter|g|350|22|nødder|^peanutbutter
havregryn|havregryn|g|1000|14|gluten|^havregryn
granola|granola|g|500|28|gluten nødder|^granola
rasp|rasp|g|300|10|gluten|^rasp
tofu|tofu|g|300|25|soja|^tofu
oliven|oliven|g|150|14||^oliven
syltagurk|syltede agurker|g|350|14|sennep|^syltede agurker
remoulade|remoulade|g|375|15|æg sennep|^remoulade
mayonnaise|mayonnaise|g|375|18|æg sennep|^mayonnaise
cashew|cashewnødder|g|150|25|nødder|^cashew
hummus|hummus|g|200|18|sesam|^hummus
salsa|tomatsalsa|g|300|18||^(tomat)?salsa$
chips|tortillachips|g|200|14||^tortillachips
olie|olie|-|||
mel|hvedemel|-|||gluten
sukker|sukker|-|||
eddike|eddike|-|||
honning|honning|-|||
sennep|sennep|-|||sennep
bouillon|bouillonterning|-|||selleri gluten
karry|karry|-|||sennep selleri
paprika|paprika|-|||
spidskommen|spidskommen|-|||
oregano|tørret oregano|-|||
timian|tørret timian|-|||
kanel|kanel|-|||
laurbær|laurbærblade|-|||
chili|chiliflager|-|||
bagepulver|bagepulver|-|||
`;

// ^ og $ betyder ordgrænse, så "Salling hakket oksekød 500 g" også genkendes
const toRegExp = (match) => new RegExp(
  match.replaceAll('~', '|').replace(/^\^/, '(?<![a-zæøå])').replace(/\$$/, '(?![a-zæøå])'), 'i',
);

// Cirka gram protein pr. 100 g/ml råvare, eller pr. stk./bundt/fed for varer i de enheder.
// Hele kyllinger og lår er regnet med ben, og bønner på dåse med lage.
const protein = Object.fromEntries(`
hakketokse 20, hakketsvin 19, kalvflæsk 19, hakketkylling 19, kyllingebryst 23, kyllingelår 12, helkylling 12, kalkun 24,
mørbrad 22, koteletter 17, flanksteak 22, oksetern 21, medister 13, flæsk 15, bacon 14, skinke 19, pølser 12, chorizo 22,
laks 20, torsk 18, rejer 17, tun 25, makrel 14, æg 7, smør 0.6, mælk 3.5, fløde 3, cremefraiche 3, feta 16, mozzarella 24,
hårdost 33, skyr 11, hytteost 12, skiveost 26, halloumi 22, yoghurt 4, flødeost 6, gulerødder 0.8, løg 1.2, hvidløg 0.2,
kartofler 2, sødkartofler 1.6, broccoli 3, blomkål 12, porrer 1.5, champignon 3, peberfrugt 1.3, squash 3, spinat 2.8,
spidskål 12, hvidkål 14, cherrytomater 1, tomater 0.9, agurk 2, salat 2, rødbeder 1.5, ærter 5.5, bønner 2, majs 3,
wokgrønt 2, aubergine 3, citron 0.5, lime 0.3, ingefær 1.8, persille 1, forårsløg 1, selleri 1.5, pastinak 1.5, græskar 10,
avocado 3, æbler 0.4, bananer 1.3, bær 1, pasta 12.5, spaghetti 12.5, lasagneplader 12.5, ris 7.5, grødris 7, bulgur 12,
couscous 13, nudler 12, gnocchi 4, flåede 1.2, tomatpuré 4, kokosmælk 1.6, linser 24, kikærter 5, kidneybønner 5,
sortebønner 5, hvidebønner 5, tortillas 5, rugbrød 6, brød 9, burgerboller 5.5, pitabrød 6, pizzadej 8, soja 8,
karrypasta 2, pesto 5, peanutbutter 25, havregryn 13, granola 10, rasp 11, tofu 14, oliven 1, syltagurk 0.5, remoulade 1,
mayonnaise 1, cashew 18, hummus 7, salsa 1, chips 7`.split(',').map((x) => {
  const [id, grams] = x.trim().split(' ');
  return [id, Number(grams)];
}));

// Cirka kcal pr. 100 g/ml råvare, eller pr. stk./bundt/fed. Samme forbehold som for protein.
const kcal = Object.fromEntries(`
hakketokse 175, hakketsvin 190, kalvflæsk 180, hakketkylling 140, kyllingebryst 110, kyllingelår 150, helkylling 150, kalkun 105,
mørbrad 120, koteletter 200, flanksteak 160, oksetern 140, medister 280, flæsk 300, bacon 300, skinke 110, pølser 250, chorizo 400,
laks 200, torsk 75, rejer 75, tun 110, makrel 180, æg 75, smør 740, mælk 50, fløde 150, cremefraiche 190, feta 270, mozzarella 280,
hårdost 400, skyr 60, hytteost 90, skiveost 340, halloumi 320, yoghurt 60, flødeost 230, gulerødder 35, løg 40, hvidløg 4,
kartofler 75, sødkartofler 85, broccoli 35, blomkål 150, porrer 30, champignon 22, peberfrugt 30, squash 50, spinat 22,
spidskål 250, hvidkål 300, cherrytomater 25, tomater 20, agurk 45, salat 20, rødbeder 43, ærter 75, bønner 30, majs 70,
wokgrønt 30, aubergine 75, citron 20, lime 15, ingefær 80, persille 15, forårsløg 30, selleri 40, pastinak 75, græskar 350,
avocado 200, æbler 80, bananer 105, bær 45, pasta 355, spaghetti 355, lasagneplader 355, ris 350, grødris 350, bulgur 350,
couscous 360, nudler 360, gnocchi 160, flåede 22, tomatpuré 85, kokosmælk 180, linser 330, kikærter 90, kidneybønner 85,
sortebønner 85, hvidebønner 80, tortillas 130, rugbrød 220, brød 250, burgerboller 150, pitabrød 165, pizzadej 260, soja 60,
karrypasta 120, pesto 450, peanutbutter 600, havregryn 370, granola 450, rasp 370, tofu 140, oliven 150, syltagurk 25, remoulade 500,
mayonnaise 700, cashew 580, hummus 300, salsa 35, chips 490`.split(',').map((x) => {
  const [id, n] = x.trim().split(' ');
  return [id, Number(n)];
}));

// kcal pr. enhed for basisvarer, der giver energi. Resten (krydderier, eddike m.m.) regnes som 0
const PANTRY_KCAL = {
  olie: { 'spsk.': 120, 'tsk.': 40, dl: 800 },
  mel: { 'spsk.': 30, 'tsk.': 10, g: 3.6 },
  sukker: { 'spsk.': 50, 'tsk.': 17, g: 4 },
  honning: { 'spsk.': 60, 'tsk.': 20 },
  bouillon: { terning: 10 },
};

export const catalog = new Map(rows.trim().split('\n').map((line) => {
  const [id, name, unit, pack, price, tags, match, piece] = line.split('|');
  const pantry = unit === '-';
  return [id, {
    id, name, unit, pantry,
    pack: Number(pack), price: Number(price),
    // Gram protein pr. enhed (g, ml, stk, bundt eller fed)
    protein: pantry ? 0 : protein[id] / (unit === 'g' || unit === 'ml' ? 100 : 1),
    // kcal pr. enhed. Basisvarer har deres egen enhed pr. opskrift, se pantryKcal
    kcal: pantry ? 0 : kcal[id] / (unit === 'g' || unit === 'ml' ? 100 : 1),
    tags: (tags ?? '').split(' ').filter(Boolean),
    match: match ? toRegExp(match) : null,
    piece: Number(piece) || null,
  }];
}));

/** kcal for en mængde basisvare, fx 2 spsk. olie */
export const pantryKcal = (id, amount, unit) => (PANTRY_KCAL[id]?.[unit] ?? 0) * (amount ?? 0);

/** "3 x 400 g" -> { amount: 1200, unit: 'g' } */
export function parseSize(size) {
  const m = /^(?:(\d+)\s*[x×]\s*)?(\d+(?:,\d+)?)\s*(kg|g|l|ml|stk|bundt)\b/i.exec(size);
  if (!m) return null;
  const unit = m[3].toLowerCase();
  const factor = unit === 'kg' || unit === 'l' ? 1000 : 1;
  return {
    amount: Number(m[1] ?? 1) * Number(m[2].replace(',', '.')) * factor,
    unit: { kg: 'g', l: 'ml' }[unit] ?? unit,
  };
}
