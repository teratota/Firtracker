import { EventSubscription, requireOptionalNativeModule } from 'expo-modules-core';

interface WearLinkNative {
  putState(path: string, json: string): Promise<boolean>;
  drainEvents(): Promise<string[]>;
  connectedNodes(): Promise<string[]>;
  addListener(event: 'onWearEvent', cb: () => void): EventSubscription;
}

// Module absent (ancienne build, iOS…) : la liaison montre est simplement désactivée.
const WearLink = requireOptionalNativeModule<WearLinkNative>('WearLink');

export const wearAvailable = !!WearLink;

export async function putState(path: string, data: unknown): Promise<boolean> {
  if (!WearLink) return false;
  return WearLink.putState(path, JSON.stringify(data));
}

export async function drainEvents(): Promise<any[]> {
  if (!WearLink) return [];
  const lines = await WearLink.drainEvents();
  return lines.flatMap((l) => {
    try {
      return [JSON.parse(l)];
    } catch {
      return [];
    }
  });
}

export async function connectedWatches(): Promise<string[]> {
  if (!WearLink) return [];
  try {
    return await WearLink.connectedNodes();
  } catch {
    return [];
  }
}

export function onWearEvent(cb: () => void): EventSubscription | null {
  return WearLink ? WearLink.addListener('onWearEvent', cb) : null;
}
