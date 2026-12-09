import { adaptiveTarget, estimateExpenditure, isoWeek } from '../src/nutrition/adaptive.ts';
// 21 jours : tendance de 80 → 79,4 kg (−0,6 kg ≈ −0,2 kg/sem), 2 200 kcal mangées par jour.
const trend = Array.from({ length: 21 }, (_, i) => ({ date: `2026-11-${String(10 + i).padStart(2, '0')}`, weight: i % 2 ? 80 : null, trend: 80 - (0.6 * i) / 20 }));
const intake: Record<string, number> = {};
trend.forEach((p, i) => { if (i % 7 !== 3) intake[p.date] = 2200; });
const exp = estimateExpenditure(trend, intake)!;
console.log(exp);
// −0,6 kg × 7 700 / 20 j = −231 kcal/j stockées → dépense ≈ 2 431
if (Math.abs(exp.tdee - 2431) > 2) throw new Error('dépense inattendue');
const a = adaptiveTarget(exp, { target: 75, rate: -0.5 }, 79.4, 2200);
console.log(a.target, a.text);
if (a.target !== 1900) throw new Error('objectif inattendu'); // 2 431 − 550 = 1 881 → 1 900
const capped = adaptiveTarget(exp, { target: 75, rate: -0.5 }, 79.4, 2400, 250);
if (capped.target !== 2150) throw new Error('plafond inattendu');
const maint = adaptiveTarget(exp, { target: null, rate: -0.5 }, 79.4, 2200);
if (maint.target !== 2450) throw new Error('maintien inattendu');
if (estimateExpenditure(trend.slice(0, 10), intake) !== null) throw new Error('trop peu de jours');
if (isoWeek(new Date(2026, 11, 9)) !== '2026-W50') throw new Error('semaine ISO ' + isoWeek(new Date(2026, 11, 9)));
console.log('OK');
