// Hvor i butikken varerne typisk står, i den rækkefølge man går rundt. Frost til sidst, så den holder sig kold.
const SECTIONS = {
  'Frugt og grønt': 'gulerødder løg hvidløg kartofler sødkartofler broccoli blomkål porrer champignon peberfrugt squash spinat spidskål hvidkål cherrytomater tomater agurk salat rødbeder aubergine citron lime ingefær persille forårsløg selleri pastinak græskar avocado æbler bananer',
  Brød: 'rugbrød brød burgerboller pitabrød tortillas',
  'Kød og fisk': 'hakketokse hakketsvin kalvflæsk hakketkylling kyllingebryst kyllingelår helkylling kalkun mørbrad koteletter flanksteak oksetern medister flæsk bacon skinke pølser chorizo laks torsk rejer',
  Køl: 'æg smør mælk fløde cremefraiche feta mozzarella hårdost skyr hytteost skiveost halloumi yoghurt flødeost tofu hummus pizzadej gnocchi',
  Kolonial: '',
  Frost: 'ærter bønner wokgrønt bær',
};
const byId = new Map(Object.entries(SECTIONS).flatMap(([name, ids]) => ids.split(' ').filter(Boolean).map((id) => [id, name])));
export const AISLES = Object.keys(SECTIONS);
export const aisleOf = (id) => byId.get(id) ?? 'Kolonial';
