// Køkken -> navn i appen og retter. En ret kan høre til flere køkkener.
// Morgenmad har intet køkken og sorteres aldrig fra på køkken.
const table = {
  dansk: ['Dansk', `
Hakkebøffer med bløde løg | Frikadeller med kartoffelsalat | Boller i karry | Forloren hare | Karbonader med stuvede ærter og gulerødder
Krebinetter med spidskål | Kålpande med hakket gris og ris | Biksemad med spejlæg | Oksegryde med rodfrugter | Mørbradgryde med bacon og champignon
Mørbradbøffer med bløde løg | Mørbrad med ovnbagte rodfrugter | Koteletter i fad | Stegte koteletter med æblekål | Stegt flæsk med persillesovs
Medister med stuvet hvidkål | Medister med varm kartoffelsalat | Pølser med mos og ærter | Kartoffel-porresuppe med bacon | Æggekage med bacon og tomat
Tærte med skinke og porrer | Kylling i karry | Ovnbagte kyllingelår med kartofler | Kylling med kartofler og spidskål | Hel stegt kylling med agurkesalat
Citronkylling med rodfrugter | Kyllingefrikassé med ærter | Kalkun i flødesauce med champignon | Ovnbagt laks med kartofler og spinat
Laksefrikadeller med skyrdressing | Laks i fad med grøntsager | Torsk med sennepssauce | Paneret fisk med remoulade | Fiskefrikadeller med gulerodssalat
Bagte kartofler med tunsalat | Linsefrikadeller med ovnkartofler | Græskarsuppe med kokos | Broccolitærte | Porretærte med hytteost
Flødekartofler med grøntsagsbøffer | Rodfrugtgryde med bønner | Rødbedebøffer med feta | Pandekager med spinat og hytteost | Risengrød | Linsesuppe med bacon
Kartoffelsalat med æg og skinke | Rugbrød med æg og tomat | Rugbrød med makrel og æg | Tunsalat på rugbrød | Hytteost med rugbrød og agurk
Kartoffelmad med mayonnaise | Avocadomad med æg | Pastasalat med skinke og ærter`],
  italiensk: ['Italiensk', `
Spaghetti med kødsauce | Klassisk lasagne | Kødboller i tomatsauce med pasta | Pasta carbonara | Pizza med skinke og champignon
Pizza med chorizo og peberfrugt | Ovnbagt pasta med pølser | Pasta med kylling og pesto | Kylling Alfredo med broccoli | Kyllingelår i tomat og oliven
Pasta med laks og spinat | Ovnbagt torsk med tomat og oliven | Pasta med rejer og hvidløg | Pasta med tun og tomat | Ovnpasta med tun og majs
Linsebolognese | Gnocchi med tomat og mozzarella i fad | Gnocchi med pesto og broccoli | Spinatlasagne | Pasta med bagt feta og tomat
Pasta med svampe og fløde | Pasta med aubergine og tomat | Spaghetti med ærter og citron | Squashpasta med hytteost | Risotto med svampe
Græskarrisotto | Tomatsuppe med ostebrød | Minestrone | Kartoffelpizza med pesto | Pizza med grønt og feta
Pastasalat med skinke og ærter | Pastasalat med pesto og mozzarella | Bønnesalat med tun`],
  asiatisk: ['Asiatisk', `
Kinesisk hakket gris med nudler | Asiatisk oksesalat med nudler | Sursød svinekød | Kyllingewok med cashewnødder | Thaicurry med kylling
Peanutkylling med nudler | Kyllingesuppe med nudler | Honning-soja kyllingelår med broccoli | Teriyakilaks med ris og broccoli
Fiskecurry med kokos | Stegte ris med rejer | Rød curry med rejer | Tofuwok med nudler | Peanuttofu med ris og broccoli | Tofu i rød curry
Stegte ris med æg og grønt | Græskarsuppe med kokos
Bibimbap med oksekød | Pad thai med rejer | Ramen med kylling og æg | Vietnamesisk nudelsalat med mørbrad | Sprød kylling med soja og lime
Risskål med tun og avocado | Hurtig nudelsuppe med æg | Risskål med rejer og avocado | Kold nudelsalat med peanut`],
  indisk: ['Indisk', `
Indisk oksecurry | Butter chicken | Fiskecurry med kokos | Linse-dahl med ris | Kikærtecurry med blomkål
Tandoorikylling med ris og agurkeyoghurt | Kyllingebiryani | Keema med ærter og ris | Aloo gobi med yoghurt | Spinatcurry med halloumi
Indisk linsesuppe | Pita med karrykikærter og yoghurt | Karrykylling med ris og æble`],
  mexicansk: ['Mexicansk', `
Chili con carne | Tacos med oksekød | Mexicansk ovnret med tortillachips | Fajitas med flanksteak | Kyllingefajitas fra plade | Mexicansk kyllingesuppe
Hvid chili med kylling | Laksetacos med kålsalat | Vegetarisk chili | Bønnetacos med avocado | Quesadillas med bønner og ost | Enchiladas med søde kartofler
Bagte søde kartofler med bønner og feta | Salatwraps med hakket kylling
Wrap med kylling og grønt | Burritobowl med bønner og avocado | Quesadilla med ost og majs`],
  amerikansk: ['Amerikansk', `
Burger med ovnkartofler | Chili con carne | Hvid chili med kylling | Kylling Alfredo med broccoli | Cæsarsalat med kylling | Kyllingeburger med kålsalat
Halloumiburger | Bagte søde kartofler med bønner og feta
Sloppy Joes | Amerikansk farsbrød med kartoffelmos | Mac and cheese med broccoli | Cajunkylling med pasta | BBQ-kyllingelår med coleslaw
Steaksandwich med peberfrugt og ost | Jambalaya med chorizo og rejer | Cheeseburgerbowl med kartofler
Grillet ostesandwich med tomat | Cobbsalat med kylling og bacon | BLT-sandwich | Tuna melt`],
  mellemøstlig: ['Græsk og mellemøstlig', `
Moussaka | Pitabrød med krydret oksekød | Koteletter med tomat og feta i ovn | Kyllingespyd med tzatziki og bulgur | Marokkansk kylling med couscous
Kyllingefrikadeller med tzatziki | Kalkunwraps med hummus | Linsesuppe med gulerod | Kikærtegryde med spinat og feta | Hjemmelavede falafler i pita
Halloumiburger | Halloumi med ovnbagte grøntsager og couscous | Blomkålssuppe med sprøde kikærter | Shakshuka | Bagt blomkål med hummus og bulgur
Bulgursalat med feta og rødbeder | Fyldte peberfrugter
Kikærtesalat med agurk og citron | Wrap med hummus og krydrede kikærter | Couscoussalat med feta | Bønnesalat med feta og tomat | Pita med æggesalat`],
  europæisk: ['Andet europæisk', `
Shepherd's pie | Gullasch med kartoffelmos | Flanksteak med ovnkartofler og bønner | Bøf stroganoff | Pølsegryde med paprika | Tærte med skinke og porrer
Risret med chorizo og kylling | Bønnegryde med chorizo | Kalkunschnitzel med ærter og kartofler | Fiskesuppe med laks og torsk
Spansk tortilla med salat | Grøntsagsfrittata med feta | Ratatouille med bulgur | Fyldte peberfrugter
Rissalat med kylling og peberfrugt | Grøntsagsomelet | Omelet med skinke og ost | Omelet med spinat og hytteost`],
};

// Flere retter fra retter-4.js
import { cuisines as more } from './retter-4.js';
for (const [id, titles] of Object.entries(more)) table[id][1] += `\n${titles}`;

export const CUISINES = Object.fromEntries(Object.entries(table).map(([id, [name]]) => [id, name]));

export const cuisinesByTitle = new Map();
for (const [id, [, titles]] of Object.entries(table)) {
  for (const title of titles.split(/[|\n]/).map((t) => t.trim()).filter(Boolean)) {
    cuisinesByTitle.set(title, [...(cuisinesByTitle.get(title) ?? []), id]);
  }
}
