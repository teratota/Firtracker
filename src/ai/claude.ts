import * as SecureStore from 'expo-secure-store';
import { Storage } from 'expo-sqlite/kv-store';

/**
 * Appel direct à l'API Claude (Anthropic) avec la clé de l'utilisateur.
 * La clé reste sur le téléphone (stockage chiffré Android Keystore via expo-secure-store).
 */

const KEY_NAME = 'fittracker_claude_key';
const MODEL_KEY = 'fittracker.claude.model';

export const MODELS = [
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', hint: 'Recommandé : rapide et précis' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', hint: 'Le plus économique' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5', hint: 'Le plus poussé, plus cher' },
];
export const DEFAULT_MODEL = 'claude-sonnet-5-5';

export async function getApiKey(): Promise<string | null> {
  try {
    return (await SecureStore.getItemAsync(KEY_NAME)) || null;
  } catch {
    return null;
  }
}

export async function saveApiKey(key: string | null) {
  if (key) await SecureStore.setItemAsync(KEY_NAME, key.trim());
  else await SecureStore.deleteItemAsync(KEY_NAME);
}

export function getModel(): string {
  try {
    return Storage.getItemSync(MODEL_KEY) || DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
  }
}

export function saveModel(id: string) {
  try {
    Storage.setItemSync(MODEL_KEY, id);
  } catch {
    // non critique
  }
}

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export interface ToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export class ClaudeError extends Error {
  kind: 'no_key' | 'auth' | 'quota' | 'overloaded' | 'network' | 'other';
  constructor(kind: ClaudeError['kind'], message: string) {
    super(message);
    this.kind = kind;
  }
}

interface CallOptions {
  system: string;
  messages: ChatMessage[];
  maxTokens?: number;
  tool?: ToolDef;
  timeoutMs?: number;
}

/** Envoie la requête ; avec `tool`, force Claude à répondre via cet outil et renvoie son entrée (JSON). */
export async function callClaude(o: CallOptions): Promise<{ text: string; toolInput: any | null }> {
  const key = await getApiKey();
  if (!key) throw new ClaudeError('no_key', 'Ajoute ta clé API Claude dans le coach.');
  const body: Record<string, unknown> = {
    model: getModel(),
    max_tokens: o.maxTokens ?? 2000,
    system: o.system,
    messages: o.messages,
  };
  if (o.tool) {
    body.tools = [o.tool];
    body.tool_choice = { type: 'tool', name: o.tool.name };
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), o.timeoutMs ?? 90000);
  let res: Response;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2026-10-21',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch {
    throw new ClaudeError('network', 'Pas de connexion Internet (ou délai dépassé).');
  } finally {
    clearTimeout(t);
  }
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message ?? `Erreur ${res.status}`;
    if (res.status === 401 || res.status === 403) throw new ClaudeError('auth', 'Clé API refusée : vérifie-la.');
    if (res.status === 429) throw new ClaudeError('quota', 'Limite atteinte ou crédit épuisé sur ton compte Anthropic.');
    if (res.status === 529 || res.status >= 500) throw new ClaudeError('overloaded', 'Claude est surchargé, réessaie dans un instant.');
    throw new ClaudeError('other', msg);
  }
  const blocks: any[] = Array.isArray(json?.content) ? json.content : [];
  const text = blocks
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  const tool = blocks.find((b) => b.type === 'tool_use');
  return { text, toolInput: tool?.input ?? null };
}
