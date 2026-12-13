import { useEffect, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { parseVoiceCommand, VoiceCommand } from '../form/voice';

/** Propriétaire courant de la reconnaissance vocale (les écouteurs d'événements sont globaux). */
let voiceCommandsActive = false;
export const isVoiceCommandsActive = () => voiceCommandsActive;

/**
 * Écoute en continu des commandes vocales (« go », « pause », « reprends », « stop »).
 * L'écoute est relancée à chaque fin de phrase tant que `enabled` est vrai.
 */
export function useVoiceCommands(enabled: boolean, onCommand: (c: VoiceCommand) => void) {
  const [state, setState] = useState<'off' | 'listening' | 'denied' | 'unavailable'>('off');
  const on = useRef(false);
  const cb = useRef(onCommand);
  cb.current = onCommand;
  const lastAt = useRef(0);

  const start = () => {
    if (!on.current) return;
    try {
      ExpoSpeechRecognitionModule.start({
        lang: 'fr-FR',
        interimResults: true,
        continuous: true,
        requiresOnDeviceRecognition: ExpoSpeechRecognitionModule.supportsOnDeviceRecognition(),
        contextualStrings: ['go', 'pause', 'reprends', 'stop', 'démarre'],
      });
    } catch {
      setState('unavailable');
    }
  };

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (cancelled) return;
      if (!perm.granted) return setState('denied');
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) return setState('unavailable');
      on.current = true;
      voiceCommandsActive = true;
      setState('listening');
      start();
    })();
    return () => {
      cancelled = true;
      on.current = false;
      voiceCommandsActive = false;
      setState('off');
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {}
    };
  }, [enabled]);

  useSpeechRecognitionEvent('result', (e) => {
    if (!on.current) return;
    const cmd = parseVoiceCommand(e.results[0]?.transcript ?? '');
    if (!cmd || Date.now() - lastAt.current < 1500) return;
    lastAt.current = Date.now();
    cb.current(cmd);
    // Repart d'une transcription vide pour ne pas relire la même commande.
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {}
  });
  useSpeechRecognitionEvent('end', () => {
    if (on.current) setTimeout(start, 250);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!on.current) return;
    if (e.error === 'not-allowed') {
      on.current = false;
      setState('denied');
    }
  });

  return state;
}
