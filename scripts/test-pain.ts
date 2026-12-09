import { riskFor } from '../src/pain/zones.ts';
const knee = [{ id: '1', zone: 'genou' as const, level: 2 as const, since: '2026-12-01', healed: null, note: null }];
if (!riskFor('Squats', knee)) throw new Error('squat genou');
if (riskFor('Développé couché', knee)) throw new Error('développé couché');
const healed = [{ ...knee[0], healed: '2026-12-05' }];
if (riskFor('Squats', healed)) throw new Error('guéri');
console.log('OK');
