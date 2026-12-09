// Pour les tests : résout les imports sans extension (« ../data/muscles ») vers les fichiers .ts.
// Usage : node --experimental-strip-types --import ./scripts/ts-resolve.mjs scripts/test-xxx.ts
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); } catch (e) {
    if (spec.startsWith('.') && !/\\.[cm]?[jt]sx?$/.test(spec)) return next(spec + '.ts', ctx);
    throw e;
  }
}`));
