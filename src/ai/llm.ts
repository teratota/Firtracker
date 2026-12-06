import { Storage } from 'expo-sqlite/kv-store';
import { callClaude, ChatMessage, getApiKey, getModel, MODELS, ToolDef } from './claude';
import { callGemini, getGeminiKey, getGeminiModel } from './gemini';

/** Fournisseur d'IA du coach : Gemini (clé gratuite Google) ou Claude (Anthropic, payant à l'usage). */
export type Provider = 'gemini' | 'claude';
const PROVIDER_KEY = 'fittracker.ai.provider';

export function getProvider(): Provider {
  try {
    return (Storage.getItemSync(PROVIDER_KEY) as Provider) || 'gemini';
  } catch {
    return 'gemini';
  }
}

export function saveProvider(p: Provider) {
  try {
    Storage.setItemSync(PROVIDER_KEY, p);
  } catch {
    // non critique
  }
}

export async function hasKey(p: Provider = getProvider()): Promise<boolean> {
  return !!(p === 'gemini' ? await getGeminiKey() : await getApiKey());
}

export function modelLabel(): string {
  if (getProvider() === 'gemini') return `Gemini · ${getGeminiModel() ?? 'auto'}`;
  return `Claude · ${MODELS.find((m) => m.id === getModel())?.label ?? getModel()}`;
}

export function callLLM(o: { system: string; messages: ChatMessage[]; maxTokens?: number; tool?: ToolDef; timeoutMs?: number }) {
  return getProvider() === 'gemini' ? callGemini(o) : callClaude(o);
}
