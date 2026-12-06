import * as SecureStore from 'expo-secure-store';
import { Storage } from 'expo-sqlite/kv-store';
import { ClaudeError, ChatMessage, ToolDef } from './claude';

/**
 * Appel direct à l'API Gemini (Google AI Studio) avec la clé gratuite de l'utilisateur.
 * Le modèle est choisi automatiquement parmi ceux que la clé peut utiliser (le « Flash » le plus récent).
 */

const KEY_NAME = 'fittracker_gemini_key';
const MODEL_KEY = 'fittracker.gemini.model';
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export async function getGeminiKey(): Promise<string | null> {
  try {
    return (await SecureStore.getItemAsync(KEY_NAME)) || null;
  } catch {
    return null;
  }
}

export async function saveGeminiKey(key: string | null) {
  if (key) await SecureStore.setItemAsync(KEY_NAME, key.trim());
  else await SecureStore.deleteItemAsync(KEY_NAME);
}

export function getGeminiModel(): string | null {
  try {
    return Storage.getItemSync(MODEL_KEY) || null;
  } catch {
    return null;
  }
}

function saveGeminiModel(m: string) {
  try {
    Storage.setItemSync(MODEL_KEY, m);
  } catch {
    // non critique
  }
}

const version = (name: string) =>
  (name.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? '0').split('.').map(Number).reduce((t, v, i) => t + v / 100 ** i, 0);

/** Modèles candidats, du meilleur au plus léger : Flash stables récents, puis Flash-Lite. */
async function candidateModels(key: string): Promise<string[]> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key }, signal: ctrl.signal });
    if (res.status === 400 || res.status === 401 || res.status === 403)
      throw new ClaudeError('auth', 'Clé Gemini refusée : vérifie-la.');
    const json: any = await res.json();
    const names: string[] = (json?.models ?? [])
      .filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .map((m: any) => String(m.name).replace(/^models\//, ''))
      .filter((n: string) => /^gemini-[\d.]+-flash(-lite)?$/.test(n));
    const flash = names.filter((n) => !n.endsWith('-lite')).sort((a, b) => version(b) - version(a));
    const lite = names.filter((n) => n.endsWith('-lite')).sort((a, b) => version(b) - version(a));
    if (flash.length || lite.length) return [...flash, ...lite];
  } catch (e) {
    if (e instanceof ClaudeError) throw e;
  } finally {
    clearTimeout(t);
  }
  return ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];
}

/** Convertit le schéma JSON des outils au format OpenAPI attendu par Gemini (nullable au lieu de type: [x, 'null']). */
function toGeminiSchema(s: any): any {
  if (Array.isArray(s)) return s.map(toGeminiSchema);
  if (!s || typeof s !== 'object') return s;
  const out: any = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'type' && Array.isArray(v)) {
      const t = (v as string[]).filter((x) => x !== 'null');
      out.type = t[0] ?? 'string';
      if ((v as string[]).includes('null')) out.nullable = true;
    } else if (k === 'minimum' || k === 'maximum') {
      // non pris en charge partout : on l'indique dans la description
      continue;
    } else out[k] = toGeminiSchema(v);
  }
  return out;
}

interface CallOptions {
  system: string;
  messages: ChatMessage[];
  maxTokens?: number;
  tool?: ToolDef;
  timeoutMs?: number;
}

async function once(key: string, model: string, o: CallOptions) {
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: o.system }] },
    contents: o.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    // Les modèles Gemini « réfléchissent » avant de répondre : on laisse de la marge.
    generationConfig: { maxOutputTokens: Math.max(4096, (o.maxTokens ?? 2000) * 2) },
  };
  if (o.tool) {
    body.tools = [
      { functionDeclarations: [{ name: o.tool.name, description: o.tool.description, parameters: toGeminiSchema(o.tool.input_schema) }] },
    ];
    body.toolConfig = { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: [o.tool.name] } };
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), o.timeoutMs ?? 90000);
  try {
    const res = await fetch(`${BASE}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const json: any = await res.json().catch(() => ({}));
    return { status: res.status, json };
  } catch {
    throw new ClaudeError('network', 'Pas de connexion Internet (ou délai dépassé).');
  } finally {
    clearTimeout(t);
  }
}

export async function callGemini(o: CallOptions): Promise<{ text: string; toolInput: any | null }> {
  const key = await getGeminiKey();
  if (!key) throw new ClaudeError('no_key', 'Ajoute ta clé Gemini dans le coach.');
  const saved = getGeminiModel();
  const models = saved ? [saved, ...(await candidateModels(key)).filter((m) => m !== saved)] : await candidateModels(key);
  let lastMsg = 'Gemini indisponible';
  for (const model of models.slice(0, 5)) {
    const { status, json } = await once(key, model, o);
    if (status === 200) {
      if (model !== saved) saveGeminiModel(model);
      const parts: any[] = json?.candidates?.[0]?.content?.parts ?? [];
      const call = parts.find((p) => p.functionCall)?.functionCall;
      const text = parts
        .filter((p) => typeof p.text === 'string' && !p.thought)
        .map((p) => p.text)
        .join('\n')
        .trim();
      if (!call && !text) {
        const reason = json?.candidates?.[0]?.finishReason ?? json?.promptFeedback?.blockReason;
        throw new ClaudeError('other', `Réponse vide de Gemini${reason ? ` (${reason})` : ''}, réessaie.`);
      }
      return { text, toolInput: call?.args ?? null };
    }
    lastMsg = json?.error?.message ?? `Erreur ${status}`;
    if (status === 400 && /API key/i.test(lastMsg)) throw new ClaudeError('auth', 'Clé Gemini refusée : vérifie-la.');
    if (status === 401 || status === 403) throw new ClaudeError('auth', 'Clé Gemini refusée : vérifie-la.');
    // Modèle introuvable ou sans quota gratuit pour ce modèle : on essaie le suivant.
    if (status === 404 || (status === 429 && /limit: ?0|free_tier/i.test(lastMsg))) continue;
    if (status === 429) throw new ClaudeError('quota', 'Quota gratuit Gemini atteint pour le moment, réessaie plus tard.');
    if (status >= 500) throw new ClaudeError('overloaded', 'Gemini est surchargé, réessaie dans un instant.');
    throw new ClaudeError('other', lastMsg);
  }
  throw new ClaudeError('other', lastMsg);
}

/**
 * Vérifie la clé pas à pas (liste des modèles, puis petit test sur les meilleurs candidats),
 * avec des délais courts : ne reste jamais bloqué, et renvoie le détail des essais en cas d'échec.
 */
export async function testGeminiKey(key: string, onStep: (s: string) => void): Promise<string> {
  onStep('Vérification de la clé…');
  const models = await candidateModels(key.trim());
  const tried: string[] = [];
  for (const model of models.slice(0, 4)) {
    onStep(`Test du modèle ${model}…`);
    try {
      const { status, json } = await once(key.trim(), model, {
        system: 'Réponds juste OK.',
        messages: [{ role: 'user', content: 'Test' }],
        maxTokens: 20,
        timeoutMs: 30000,
      });
      if (status === 200) {
        saveGeminiModel(model);
        return model;
      }
      const msg = String(json?.error?.message ?? `erreur ${status}`);
      if (status === 400 && /API key/i.test(msg)) throw new ClaudeError('auth', 'Clé Gemini refusée : vérifie-la.');
      if (status === 401 || status === 403) throw new ClaudeError('auth', `Clé Gemini refusée (${msg.slice(0, 120)})`);
      tried.push(`${model} : ${status} ${msg.slice(0, 90)}`);
    } catch (e) {
      if (e instanceof ClaudeError && e.kind === 'auth') throw e;
      tried.push(`${model} : délai dépassé ou réseau`);
    }
  }
  throw new ClaudeError('other', `Aucun modèle n'a répondu :\n${tried.join('\n')}`);
}
