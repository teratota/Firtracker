import { parseSpokenMeal } from '../src/nutrition/voiceParser.ts';
const cases: [string, [string, number][]][] = [
  ['150 g de riz, un steak haché et une pomme', [['riz', 150], ['steak haché', 100], ['pomme', 150]]],
  ["J'ai mangé deux œufs avec 2 tranches de pain complet", [['œufs', 110], ['pain complet', 60]]],
  ['un bol de soupe de légumes puis un yaourt', [['soupe de légumes', 250], ['yaourt', 125]]],
  ['200g de poulet + 1 cuillère à soupe d’huile d’olive', [['poulet', 200], ["huile d'olive", 15]]],
  ['une demi baguette', [['baguette', 125]]],
  ['25 cl de jus d’orange', [["jus d'orange", 250]]],
];
let fail = 0;
for (const [txt, exp] of cases) {
  const got = parseSpokenMeal(txt).map((x) => [x.food, x.grams]);
  const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++;
  console.log(ok ? 'OK ' : 'KO ', txt, '→', JSON.stringify(got));
}
if (fail) process.exit(1);
