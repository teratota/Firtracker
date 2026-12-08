import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Storage } from 'expo-sqlite/kv-store';
import { Button, Chip } from './ui';
import MascotView from './MascotView';
import MusclesSummary from './MusclesSummary';
import { ChatMessage, ClaudeError, getApiKey, getModel, MODELS, saveApiKey, saveModel } from '../ai/claude';
import { getGeminiKey, saveGeminiKey, testGeminiKey } from '../ai/gemini';
import { callLLM, getProvider, hasKey, modelLabel, Provider, saveProvider } from '../ai/llm';
import { aiChat, aiDesignSession, aiPlanWeek, AiPlan, AiSession, WEEK_DAYS } from '../ai/coach';
import { currentMascot } from '../mascots';
import { colors, radius, spacing } from '../theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Charge une séance dans le formulaire (guided = lancer directement le mode guidé). */
  onUseSession: (s: AiSession, guided: boolean) => void;
}

type Tab = 'seance' | 'semaine' | 'chat';

const PLAN_KEY = 'fittracker.coach.plan';
const CHAT_KEY = 'fittracker.coach.chat';

interface StoredPlan {
  createdAt: string;
  request: string;
  plan: AiPlan;
  done: Record<string, boolean>;
}

function readJSON<T>(key: string): T | null {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeJSON(key: string, v: unknown) {
  try {
    Storage.setItemSync(key, JSON.stringify(v));
  } catch {
    // non critique
  }
}

const errText = (e: unknown) => (e instanceof ClaudeError || e instanceof Error ? e.message : String(e));

/** Coach IA (Claude) : conception de séances, planification de la semaine et discussion. */
export default function CoachSheet({ visible, onClose, onUseSession }: Props) {
  const [keyOk, setHasKey] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('seance');

  useEffect(() => {
    if (visible) hasKey().then(setHasKey);
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>🤖 Coach IA</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer le coach">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        {keyOk === null ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
        ) : !keyOk ? (
          <KeySetup onDone={() => setHasKey(true)} />
        ) : (
          <>
            <View style={styles.tabs}>
              {(
                [
                  ['seance', 'Créer une séance'],
                  ['semaine', 'Ma semaine'],
                  ['chat', 'Discuter'],
                ] as [Tab, string][]
              ).map(([k, l]) => (
                <Pressable key={k} onPress={() => setTab(k)} style={[styles.tab, tab === k && styles.tabOn]} accessibilityLabel={l}>
                  <Text style={[styles.tabText, tab === k && styles.tabTextOn]}>{l}</Text>
                </Pressable>
              ))}
            </View>
            {tab === 'seance' ? (
              <SessionTab onUse={onUseSession} />
            ) : tab === 'semaine' ? (
              <WeekTab onUse={onUseSession} />
            ) : (
              <ChatTab />
            )}
            <Pressable onPress={() => setHasKey(false)} style={styles.keyLink} accessibilityLabel="Réglages du coach IA">
              <Text style={styles.keyLinkText}>{modelLabel()} · Clé API ⚙️</Text>
            </Pressable>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}

/* -------------------------------- Configuration de la clé -------------------------------- */

function KeySetup({ onDone }: { onDone: () => void }) {
  const [provider, setProvider] = useState<Provider>(getProvider());
  const [key, setKey] = useState('');
  const [model, setModel] = useState(getModel());
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState(false);
  const [step, setStep] = useState('');

  useEffect(() => {
    hasKey(provider).then(setExisting);
    setKey('');
  }, [provider]);

  const save = async () => {
    saveProvider(provider);
    if (provider === 'claude') saveModel(model);
    if (!key.trim()) {
      if (existing) onDone();
      else Alert.alert('Clé manquante', provider === 'gemini' ? 'Colle ta clé Gemini (elle commence par « AIza »).' : 'Colle ta clé API (elle commence par « sk-ant- »).');
      return;
    }
    setBusy(true);
    const old = provider === 'gemini' ? await getGeminiKey() : await getApiKey();
    try {
      if (provider === 'gemini') {
        await testGeminiKey(key, setStep);
        await saveGeminiKey(key);
      } else {
        setStep('Test de la clé Claude…');
        await saveApiKey(key);
        await callLLM({ system: 'Réponds juste « OK ».', messages: [{ role: 'user', content: 'Test' }], maxTokens: 20, timeoutMs: 30000 });
      }
      onDone();
    } catch (e) {
      if (provider === 'gemini') await saveGeminiKey(old);
      else await saveApiKey(old);
      Alert.alert('Clé non valide', errText(e));
    } finally {
      setBusy(false);
      setStep('');
    }
  };

  const gemini = provider === 'gemini';
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={styles.center}>
        <MascotView mascot={currentMascot()} mood="content" color={colors.accent} size={110} />
      </View>
      <Text style={styles.label}>IA utilisée</Text>
      <View style={styles.chips}>
        <Chip label="Gemini (gratuit)" selected={gemini} onPress={() => setProvider('gemini')} />
        <Chip label="Claude (payant)" selected={!gemini} onPress={() => setProvider('claude')} />
      </View>
      {gemini ? (
        <>
          <Text style={styles.p}>
            Le coach utilise <Text style={styles.b}>Gemini</Text> (Google) avec ta clé gratuite. Il faut Internet.
          </Text>
          <Text style={styles.p}>1. Ouvre Google AI Studio avec ton compte Google.</Text>
          <Text style={styles.p}>2. « Create API key » (ou « Créer une clé API »), puis copie la clé.</Text>
          <Text style={styles.p}>3. Colle-la ci-dessous : elle reste chiffrée sur ton téléphone.</Text>
          <Button
            label="Ouvrir Google AI Studio"
            variant="secondary"
            small
            onPress={() => Linking.openURL('https://aistudio.google.com/apikey')}
            style={{ marginVertical: spacing.sm }}
          />
        </>
      ) : (
        <>
          <Text style={styles.p}>
            Le coach utilise <Text style={styles.b}>Claude</Text> (Anthropic) : l’API est facturée à part de l’abonnement Claude Pro.
          </Text>
          <Text style={styles.p}>1. Crée un compte sur console.anthropic.com et ajoute un peu de crédit.</Text>
          <Text style={styles.p}>2. « API Keys » › « Create Key », puis copie la clé.</Text>
          <Button
            label="Ouvrir console.anthropic.com"
            variant="secondary"
            small
            onPress={() => Linking.openURL('https://console.anthropic.com/settings/keys')}
            style={{ marginVertical: spacing.sm }}
          />
        </>
      )}
      <TextInput
        value={key}
        onChangeText={setKey}
        placeholder={existing ? 'Clé enregistrée — colle une nouvelle clé pour la remplacer' : gemini ? 'AIza…' : 'sk-ant-…'}
        placeholderTextColor={colors.textDim}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        style={styles.input}
      />
      {gemini ? (
        <Text style={styles.small}>Le modèle est choisi automatiquement (le Gemini Flash le plus récent disponible avec ta clé).</Text>
      ) : (
        <>
          <Text style={styles.label}>Modèle</Text>
          <View style={styles.chips}>
            {MODELS.map((m) => (
              <Chip key={m.id} label={m.label} selected={model === m.id} onPress={() => setModel(m.id)} />
            ))}
          </View>
          <Text style={styles.small}>{MODELS.find((m) => m.id === model)?.hint}. Une séance coûte environ 1 à 3 centimes.</Text>
        </>
      )}
      <Button label={existing && !key ? 'Continuer' : 'Enregistrer et tester'} onPress={save} loading={busy} style={{ marginTop: spacing.md }} />
      {step ? <Text style={styles.step}>{step}</Text> : null}
      {existing ? (
        <Button
          label="Supprimer la clé"
          variant="ghost"
          small
          onPress={async () => {
            if (gemini) await saveGeminiKey(null);
            else await saveApiKey(null);
            setExisting(false);
          }}
          style={{ marginTop: spacing.sm }}
        />
      ) : null}
      <Text style={styles.small}>
        Ce qui est envoyé à l’IA : ta demande et un résumé de tes séances, activités, pas et calories des derniers jours.
        {gemini ? ' Avec la clé gratuite, Google peut utiliser ces échanges pour améliorer ses modèles.' : ''}
      </Text>
    </ScrollView>
  );
}

/* ----------------------------------- Créer une séance ----------------------------------- */

const IDEAS = [
  'Séance à la maison avec mon matériel, 45 min',
  'Haut du corps, 45 min, salle',
  'Jambes, genou un peu sensible',
  'Séance courte sans matériel, 20 min',
  'Récupération active après ma course',
  'Full body pour progresser au développé couché',
];

function SessionPreview({ s }: { s: AiSession }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{s.title}</Text>
      <Text style={styles.small}>
        {s.category} · ~{s.duration_min} min
      </Text>
      {s.warmup ? <Text style={styles.warmup}>🔥 Échauffement : {s.warmup}</Text> : null}
      {s.exercises.map((e, i) => (
        <View key={i} style={styles.exRow}>
          <Text style={styles.exNum}>{i + 1}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.exName}>{e.name}</Text>
            {e.tip ? <Text style={styles.exTip}>{e.tip}</Text> : null}
          </View>
          <Text style={styles.exScheme}>
            {e.sets} × {e.minutes ? `${e.minutes} min` : e.reps}
            {e.weight_kg ? ` · ${String(e.weight_kg).replace('.', ',')} kg` : ''}
          </Text>
        </View>
      ))}
      <Text style={styles.note}>💬 {s.coach_note}</Text>
    </View>
  );
}

function SessionTab({ onUse }: { onUse: Props['onUseSession'] }) {
  const [req, setReq] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<AiSession | null>(null);

  const go = async (text = req) => {
    if (!text.trim()) return;
    setReq(text);
    setBusy(true);
    setRes(null);
    try {
      setRes(await aiDesignSession(text.trim()));
    } catch (e) {
      Alert.alert('Coach indisponible', errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Qu’est-ce que tu veux travailler aujourd’hui ?</Text>
      <TextInput
        value={req}
        onChangeText={setReq}
        placeholder="Ex. 45 min haut du corps, je veux progresser en tractions"
        placeholderTextColor={colors.textDim}
        multiline
        style={[styles.input, { minHeight: 70 }]}
      />
      <View style={styles.chips}>
        {IDEAS.map((i) => (
          <Chip key={i} label={i} selected={false} onPress={() => go(i)} />
        ))}
      </View>
      <Button label="✨ Créer ma séance" onPress={() => go()} loading={busy} disabled={!req.trim()} />
      {busy ? (
        <View style={styles.center}>
          <MascotView mascot={currentMascot()} color={colors.accent} size={110} />
          <Text style={styles.small}>Le coach prépare ta séance à partir de ton historique…</Text>
        </View>
      ) : null}
      {res ? (
        <>
          <SessionPreview s={res} />
          <MusclesSummary names={res.exercises.flatMap((e) => Array(Math.max(1, e.sets)).fill(e.name))} />
          <Button label="▶  Démarrer en mode guidé" variant="success" onPress={() => onUse(res, true)} />
          <Button label="Modifier avant de commencer" variant="secondary" onPress={() => onUse(res, false)} style={{ marginTop: spacing.sm }} />
          <Button label="Autre proposition" variant="ghost" small onPress={() => go()} style={{ marginTop: spacing.sm }} />
        </>
      ) : null}
    </ScrollView>
  );
}

/* ------------------------------------- Ma semaine ------------------------------------- */

const FREQ = [2, 3, 4, 5, 6];
const LEVELS = ['Débutant', 'Intermédiaire', 'Confirmé'];

function WeekTab({ onUse }: { onUse: Props['onUseSession'] }) {
  const [stored, setStored] = useState<StoredPlan | null>(() => readJSON<StoredPlan>(PLAN_KEY));
  const [editing, setEditing] = useState(!stored);
  const [goal, setGoal] = useState('');
  const [freq, setFreq] = useState(3);
  const [level, setLevel] = useState('Intermédiaire');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const generate = async () => {
    const request = `${freq} séances, niveau ${level.toLowerCase()}. Objectif / contraintes : ${goal.trim() || 'forme générale'}. Garde les séances de course ou activités que je fais déjà avec ma montre si c'est pertinent.`;
    setBusy(true);
    try {
      const plan = await aiPlanWeek(request);
      const s: StoredPlan = { createdAt: new Date().toISOString(), request, plan, done: {} };
      writeJSON(PLAN_KEY, s);
      setStored(s);
      setEditing(false);
    } catch (e) {
      Alert.alert('Coach indisponible', errText(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleDone = (day: string) => {
    if (!stored) return;
    const s = { ...stored, done: { ...stored.done, [day]: !stored.done[day] } };
    writeJSON(PLAN_KEY, s);
    setStored(s);
  };

  if (editing || !stored) {
    return (
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Ton objectif et tes contraintes</Text>
        <TextInput
          value={goal}
          onChangeText={setGoal}
          placeholder="Ex. prendre du muscle, je cours le dimanche, pas dispo le mercredi"
          placeholderTextColor={colors.textDim}
          multiline
          style={[styles.input, { minHeight: 80 }]}
        />
        <Text style={styles.label}>Séances par semaine</Text>
        <View style={styles.chips}>
          {FREQ.map((f) => (
            <Chip key={f} label={`${f}`} selected={freq === f} onPress={() => setFreq(f)} />
          ))}
        </View>
        <Text style={styles.label}>Niveau</Text>
        <View style={styles.chips}>
          {LEVELS.map((l) => (
            <Chip key={l} label={l} selected={level === l} onPress={() => setLevel(l)} />
          ))}
        </View>
        <Button label="📅 Planifier ma semaine" onPress={generate} loading={busy} />
        {busy ? (
          <View style={styles.center}>
            <MascotView mascot={currentMascot()} color={colors.accent} size={110} />
            <Text style={styles.small}>Le coach organise ta semaine (ça peut prendre une minute)…</Text>
          </View>
        ) : null}
        {stored ? <Button label="Annuler" variant="ghost" small onPress={() => setEditing(false)} /> : null}
      </ScrollView>
    );
  }

  const order = (d: string) => WEEK_DAYS.indexOf(d);
  const sessions = [...stored.plan.sessions].sort((a, b) => order(a.day) - order(b.day));
  const doneCount = sessions.filter((s) => stored.done[s.day]).length;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ton programme · {doneCount}/{sessions.length} séances faites</Text>
        <Text style={styles.p}>{stored.plan.summary}</Text>
      </View>
      {sessions.map(({ day, session }) => {
        const isOpen = open === day;
        const done = !!stored.done[day];
        return (
          <View key={day} style={[styles.dayCard, done && { opacity: 0.6 }]}>
            <Pressable onPress={() => setOpen(isOpen ? null : day)} style={styles.dayHead} accessibilityLabel={`Séance du ${day}`}>
              <Pressable onPress={() => toggleDone(day)} hitSlop={8} accessibilityLabel={`Marquer ${day} comme fait`}>
                <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={done ? colors.success : colors.textDim} />
              </Pressable>
              <View style={{ flex: 1, marginLeft: spacing.sm }}>
                <Text style={styles.dayName}>{day.charAt(0).toUpperCase() + day.slice(1)}</Text>
                <Text style={styles.daySession} numberOfLines={1}>
                  {session.title} · {session.duration_min} min
                </Text>
              </View>
              <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
            </Pressable>
            {isOpen ? (
              <>
                <SessionPreview s={session} />
                <Button label="▶  Démarrer en mode guidé" variant="success" small onPress={() => onUse(session, true)} />
                <Button
                  label="Charger dans le formulaire"
                  variant="secondary"
                  small
                  onPress={() => onUse(session, false)}
                  style={{ marginTop: spacing.sm }}
                />
              </>
            ) : null}
          </View>
        );
      })}
      {stored.plan.tips.length ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Conseils du coach</Text>
          {stored.plan.tips.map((t, i) => (
            <Text key={i} style={styles.p}>
              • {t}
            </Text>
          ))}
        </View>
      ) : null}
      <Button label="Nouveau programme" variant="secondary" onPress={() => setEditing(true)} />
    </ScrollView>
  );
}

/* -------------------------------------- Discussion -------------------------------------- */

const STARTERS = [
  'Comment progresser plus vite en tractions ?',
  'Que manger après ma séance ?',
  'Analyse ma dernière semaine',
  'J’ai des courbatures, je m’entraîne quand même ?',
];

function ChatTab() {
  const [msgs, setMsgs] = useState<ChatMessage[]>(() => readJSON<ChatMessage[]>(CHAT_KEY) ?? []);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<any>(null);

  const send = async (content = text) => {
    const c = content.trim();
    if (!c || busy) return;
    const next: ChatMessage[] = [...msgs, { role: 'user', content: c }];
    setMsgs(next);
    setText('');
    setBusy(true);
    try {
      const answer = await aiChat(next);
      const all: ChatMessage[] = [...next, { role: 'assistant', content: answer }];
      setMsgs(all);
      writeJSON(CHAT_KEY, all.slice(-40));
    } catch (e) {
      setMsgs(msgs);
      setText(c);
      Alert.alert('Coach indisponible', errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.body}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {msgs.length === 0 ? (
          <View style={styles.center}>
            <MascotView mascot={currentMascot()} mood="content" color={colors.accent} size={110} />
            <Text style={styles.p}>Pose-moi tes questions : entraînement, récupération, nutrition, motivation…</Text>
            <View style={[styles.chips, { justifyContent: 'center' }]}>
              {STARTERS.map((s) => (
                <Chip key={s} label={s} selected={false} onPress={() => send(s)} />
              ))}
            </View>
          </View>
        ) : (
          msgs.map((m, i) => (
            <View key={i} style={[styles.bubble, m.role === 'user' ? styles.me : styles.bot]}>
              <Text style={m.role === 'user' ? styles.meText : styles.botText}>{m.content}</Text>
            </View>
          ))
        )}
        {busy ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} /> : null}
      </ScrollView>
      <View style={styles.composer}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Écris au coach…"
          placeholderTextColor={colors.textDim}
          multiline
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
        />
        <Pressable onPress={() => send()} disabled={busy || !text.trim()} accessibilityLabel="Envoyer" style={styles.send}>
          <Ionicons name="send" size={20} color={colors.onAccent} />
        </Pressable>
      </View>
      {msgs.length ? (
        <Pressable
          onPress={() => {
            setMsgs([]);
            writeJSON(CHAT_KEY, []);
          }}
          style={styles.keyLink}
        >
          <Text style={styles.keyLinkText}>Effacer la discussion</Text>
        </Pressable>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 4,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center' },
  tabOn: { backgroundColor: colors.tabActive },
  tabText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  tabTextOn: { color: colors.text },
  body: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  center: { alignItems: 'center', marginVertical: spacing.md },
  p: { color: colors.text, fontSize: 15, lineHeight: 21, marginBottom: 6 },
  b: { fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: 12, marginTop: 4, textAlign: 'center' },
  label: { color: colors.text, fontWeight: '700', fontSize: 15, marginTop: spacing.md, marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: spacing.sm,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg, marginVertical: spacing.md },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginBottom: 4 },
  warmup: { color: colors.textMuted, fontSize: 13, marginTop: spacing.sm },
  exRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  exNum: { color: colors.accent, fontWeight: '900', width: 22 },
  exName: { color: colors.text, fontWeight: '700' },
  exTip: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  exScheme: { color: colors.textMuted, fontWeight: '700', marginLeft: 8 },
  note: { color: colors.text, fontSize: 14, lineHeight: 20, marginTop: spacing.md },
  dayCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm },
  dayHead: { flexDirection: 'row', alignItems: 'center' },
  dayName: { color: colors.text, fontWeight: '800', fontSize: 15 },
  daySession: { color: colors.textMuted, fontSize: 13 },
  bubble: { maxWidth: '85%', borderRadius: 18, padding: 12, marginBottom: spacing.sm },
  me: { alignSelf: 'flex-end', backgroundColor: colors.accent },
  bot: { alignSelf: 'flex-start', backgroundColor: colors.card },
  meText: { color: colors.onAccent, fontSize: 15, lineHeight: 21 },
  botText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  keyLink: { alignItems: 'center', paddingVertical: 8 },
  step: { color: colors.accent, textAlign: 'center', marginTop: spacing.sm, fontWeight: '700' },
  keyLinkText: { color: colors.textDim, fontSize: 12 },
});
