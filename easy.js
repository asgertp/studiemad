// Nemme retter, der kan laves i én stor portion og fryses. Efter kolon står varer, der først kommes på ved servering.
import { easy } from './retter-4.js';

export const EASY = new Map((`
Spaghetti med kødsauce
Chili con carne
Keema med ærter og ris: yoghurt
Hvid chili med kylling
Kylling i karry
Butter chicken
Pølsegryde med paprika
Risret med chorizo og kylling: citron
Bønnegryde med chorizo
Ovnbagt pasta med pølser
Mexicansk kyllingesuppe: chips, cremefraiche
Vegetarisk chili
Linse-dahl med ris
Linsebolognese
Linsesuppe med bacon
Linsesuppe med gulerod: yoghurt
Kikærtecurry med blomkål
Kikærtegryde med spinat og feta: feta
Græskarsuppe med kokos
Minestrone: hårdost
Ratatouille med bulgur
` + easy.trimStart()).trim().split('\n').map((line) => {
  const [title, fresh] = line.split(': ');
  return [title, fresh ? fresh.split(', ') : []];
}));
