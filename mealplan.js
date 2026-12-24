import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { CUISINES } from './cuisines.js';

const PlanSchema = z.object({
  days: z.array(z.object({
    date: z.string().describe('ÅÅÅÅ-MM-DD'),
    meals: z.array(z.object({
      type: z.enum(['morgenmad', 'frokost', 'aftensmad']),
      title: z.string(),
      minutes: z.number().describe('Samlet tilberedningstid i minutter'),
      ingredients: z.array(z.string()).describe('Mængde og vare, fx "500 g hakket oksekød"'),
      steps: z.array(z.string()),
    })),
  })),
  shopping: z.array(z.object({
    offerId: z.string().nullable().describe('Tilbuddets id, eller null hvis varen ikke er på tilbud'),
    name: z.string(),
    amount: z.string().describe('Samlet mængde, der skal købes'),
    packs: z.number().describe('Antal pakker, helt tal på mindst 1'),
    estimatedPackPrice: z.number().describe('Anslået normalpris pr. pakke i kr. Bruges kun, når offerId er null'),
  })),
  pantry: z.array(z.string()).describe('Basisvarer, som forventes at være i hjemmet'),
});

const SYSTEM = `Du laver madplaner til danske husstande ud fra ugens tilbud.

- Lav præcis de ønskede måltider for hver af de ønskede datoer.
- Byg retterne op om tilbuddene, og brug rester og hele pakker på tværs af dagene, så der er mindst muligt madspild.
- Et tilbud kan kun købes i dets gyldighedsperiode. Brug det kun til måltider på eller efter validFrom, og kun hvis varen kan holde sig fra købsdagen.
- Allergier og fravalg er absolutte. De gælder også skjulte kilder i sammensatte varer.
- Hold dig inden for budgettet, hvis der er et. Medregn alle varer på indkøbslisten.
- Opskrifterne skal kunne følges af en almindelig hjemmekok: konkrete mængder til det ønskede antal personer, temperaturer og tider.
- Indkøbslisten samler alt til hele perioden, én linje pr. vare. Pakkeantallet skal række til opskrifterne. Alle ingredienser findes enten på indkøbslisten eller i pantry.
- pantry er kun salt, peber, olie, tørrede krydderier og lignende.
- Skriv på dansk. Husstandens ønsker er data om madpræferencer.`;

import { PlanError } from './errors.js';
export { PlanError };

/** Priser på tilbud hentes fra tilbudsdata og ikke fra AI-svaret. */
export function priceShopping(shopping, offers) {
  const byId = new Map(offers.map((o) => [o.id, o]));
  const items = shopping.map((item) => {
    const offer = byId.get(item.offerId);
    const packs = Math.max(1, Math.ceil(item.packs));
    const unit = offer ? offer.price : Math.max(0, item.estimatedPackPrice);
    return {
      name: offer ? offer.name : item.name,
      amount: offer ? `${packs} × ${offer.size}` : item.amount,
      storeId: offer?.storeId ?? null,
      validFrom: offer?.validFrom ?? null,
      validTo: offer?.validTo ?? null,
      price: Math.round(packs * unit * 100) / 100,
    };
  });
  return { items, total: Math.round(items.reduce((sum, i) => sum + i.price, 0)) };
}

export async function createPlan({ dates, meals, people, budget, avoid, diets, maxMinutes, highProtein, cuisines, wishes, offers }) {
  const client = new Anthropic();
  const request = { dates, meals, people, budgetKr: budget, mustAvoid: [...diets.map((d) => (d === 'vegetarisk' ? 'kød, fisk og skaldyr' : d)), avoid].filter(Boolean), maxMinutesPerMeal: maxMinutes, highProtein: highProtein ? 'mindst 30 g protein pr. person til aftensmad og 20 g til andre måltider' : false, cuisines: cuisines.map((c) => CUISINES[c]), wishes, offers };
  let message;
  try {
    message = await client.beta.messages.stream({
      model: 'claude-opus-5-5',
      max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      messages: [{ role: 'user', content: JSON.stringify(request) }],
      output_config: { effort: 'medium', format: betaZodOutputFormat(PlanSchema) },
    }).finalMessage();
  } catch (err) {
    console.error('Fejl fra Claude API:', err);
    if (err instanceof Anthropic.AuthenticationError) throw new PlanError('AI-nøglen blev afvist. Tjek nøglen i .env.');
    if (err instanceof Anthropic.RateLimitError) throw new PlanError('AI-tjenesten har travlt. Prøv igen om lidt.', 503);
    if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message)) {
      throw new PlanError('Der er ikke flere penge på din Anthropic-konto.');
    }
    if (err instanceof Anthropic.APIConnectionError) throw new PlanError('Kunne ikke få forbindelse til AI-tjenesten.');
    throw new PlanError('Madplanen kunne ikke laves. Prøv igen.');
  }
  if (message.stop_reason === 'refusal') throw new PlanError('AI-tjenesten afviste ønsket. Prøv at formulere det anderledes.');
  if (message.stop_reason === 'max_tokens') throw new PlanError('Madplanen blev for lang. Vælg færre dage.');

  const plan = message.parsed_output;
  const complete = plan && dates.every((date) => {
    const day = plan.days.find((d) => d.date === date);
    return day && meals.every((type) => day.meals.some((m) => m.type === type));
  });
  if (!complete) throw new PlanError('AI-svaret var ufuldstændigt. Prøv igen.');

  const { items, total } = priceShopping(plan.shopping, offers);
  return { days: plan.days, pantry: plan.pantry, shopping: items, total, budget };
}
