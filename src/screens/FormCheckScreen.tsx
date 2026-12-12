import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import { FormCheckPlayer, formStyles as styles, fr } from '../components/FormCheckPlayer';
import { cancelAnalysis, liveAvailable, poseAvailable } from '../../modules/pose-analysis';
import LiveFormCheck from '../components/LiveFormCheck';
import { Analysis, EXERCISE_LIST, EXERCISES, ExerciseId } from '../form/analysis';
import { recordAndAnalyze } from '../form/run';
import { deleteFormCheck, readFormChecks, saveFormCheck, SavedFormCheck } from '../form/store';
import { colors, spacing } from '../theme';
import { formatShortDate, todayISO } from '../utils/format';

/** Analyse de technique par vidéo : squelette, trajectoire et vitesse de barre, contrôles notés et conseils. */
export default function FormCheckScreen() {
  const navigation = useNavigation<any>();
  const { width: winW, height: winH } = useWindowDimensions();
  const [exercise, setExercise] = useState<ExerciseId>('press');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState<SavedFormCheck[]>([]);
  const [cardW, setCardW] = useState(winW - 2 * spacing.lg);
  const [liveOpen, setLiveOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setHistory(readFormChecks());
    }, [])
  );

  const run = async (source: 'camera' | 'library') => {
    try {
      const a = await recordAndAnalyze(
        source,
        exercise,
        () => {
          setAnalysis(null);
          setSaved(false);
          setProgress({ done: 0, total: 1 });
        },
        (done, total) => setProgress({ done, total })
      );
      if (!a) return;
      setAnalysis(a);
      if (!a.reps.length)
        Alert.alert(
          'Aucune répétition repérée',
          `Le mouvement n'a pas été reconnu comme « ${EXERCISES[exercise].label} ». Vérifie l'exercice choisi et filme bien de profil.`
        );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/annul/i.test(msg)) Alert.alert('Analyse impossible', msg);
    } finally {
      setProgress(null);
    }
  };

  const save = () => {
    if (!analysis) return;
    saveFormCheck(analysis, todayISO());
    setSaved(true);
    setHistory(readFormChecks());
  };

  return (
    <Screen title="Analyse de mouvement" subtitle="Filme une série, l'appli note ta technique">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>

      {!analysis ? (
        <Card>
          <Text style={styles.label}>Exercice</Text>
          <View style={styles.chips}>
            {EXERCISE_LIST.map((e) => (
              <Chip key={e.id} label={`${e.emoji} ${e.label}`} selected={exercise === e.id} onPress={() => setExercise(e.id)} />
            ))}
          </View>
          <Text style={styles.small}>{EXERCISES[exercise].hint} Téléphone stable, 2 à 4 mètres, une série de 1 à 10 répétitions.</Text>
          {progress ? (
            <View style={styles.mt}>
              <Text style={styles.small}>
                Analyse sur le téléphone… {progress.total > 1 ? `${Math.round((100 * progress.done) / progress.total)} %` : ''}
              </Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${(100 * progress.done) / Math.max(1, progress.total)}%` }]} />
              </View>
              <Button label="Annuler" variant="ghost" small onPress={cancelAnalysis} style={styles.mt} />
            </View>
          ) : poseAvailable ? (
            <View style={[styles.row, styles.mt]}>
              <Button label="🎥 Filmer" onPress={() => run('camera')} style={styles.flex} />
              <Button label="Choisir une vidéo" variant="secondary" onPress={() => run('library')} style={styles.flex} />
            </View>
          ) : null}
          {!progress && liveAvailable ? (
            <Button label="📡 En direct : compteur et conseils à la voix" variant="secondary" onPress={() => setLiveOpen(true)} style={styles.mt} />
          ) : null}
          {progress || poseAvailable ? null : (
            <Text style={[styles.small, styles.mt]}>L'analyse de mouvement demande la dernière version de l'appli.</Text>
          )}
          <Text style={[styles.hint, styles.mt]}>
            Tout se fait sur le téléphone, hors-ligne : la vidéo n'est envoyée nulle part. Renseigne ta taille (Poids → Composition) pour des
            vitesses et des distances exactes.
          </Text>
        </Card>
      ) : (
        <View onLayout={(e) => setCardW(e.nativeEvent.layout.width)}>
          <FormCheckPlayer key={`${analysis.frames[0]?.uri}-${analysis.frames.length}`} a={analysis} width={cardW} maxH={winH * 0.6} />
          <View style={[styles.row, styles.mt]}>
            <Button label="Nouvelle analyse" variant="secondary" onPress={() => setAnalysis(null)} style={styles.flex} />
            <Button label={saved ? 'Enregistrée ✓' : 'Enregistrer'} disabled={saved || !analysis.reps.length} onPress={save} style={styles.flex} />
          </View>
        </View>
      )}

      <LiveFormCheck
        visible={liveOpen}
        exercise={exercise}
        title={EXERCISES[exercise].label}
        target={null}
        onClose={() => setLiveOpen(false)}
        onDone={(a) => {
          setLiveOpen(false);
          if (!a || !a.reps.length) {
            Alert.alert('Aucune répétition repérée', 'Place-toi bien dans le cadre, le corps entier visible.');
            return;
          }
          setSaved(false);
          setAnalysis(a);
        }}
      />

      <SectionTitle right={history.length ? <Text style={styles.hint}>Appui long = effacer</Text> : undefined}>Historique</SectionTitle>
      {history.length ? (
        history.slice(0, 15).map((h) => (
          <Pressable
            key={h.id}
            onLongPress={() => {
              deleteFormCheck(h.id);
              setHistory(readFormChecks());
            }}
            delayLongPress={400}
            style={styles.histRow}
          >
            <Text style={styles.histScore}>{h.average}</Text>
            <View style={styles.flex}>
              <Text style={styles.title}>
                {EXERCISES[h.exercise].emoji} {EXERCISES[h.exercise].label} · {h.scores.length} rép.
              </Text>
              <Text style={styles.small}>
                {formatShortDate(h.date)} · scores {h.scores.join(' / ')} · vitesse max {fr(Math.max(...h.peakSpeeds), 2)} m/s
              </Text>
              {h.cue ? <Text style={styles.hint}>{h.cue}</Text> : null}
            </View>
          </Pressable>
        ))
      ) : (
        <EmptyText>Aucune analyse enregistrée.</EmptyText>
      )}
    </Screen>
  );
}

