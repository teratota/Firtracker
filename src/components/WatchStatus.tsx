import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button, Card, SectionTitle } from './ui';
import { connectedWatches, pushWatchState, wearAvailable } from '../wear/wearSync';
import { colors, spacing } from '../theme';

/** Réglages → Galaxy Watch : état de la liaison avec l'appli montre. */
export default function WatchStatus() {
  const [nodes, setNodes] = useState<string[] | null>(null);
  const check = () => {
    setNodes(null);
    connectedWatches().then(setNodes);
    pushWatchState();
  };
  useEffect(check, []);
  if (!wearAvailable) return null;
  return (
    <>
      <SectionTitle>Galaxy Watch</SectionTitle>
      <Card>
        <Text style={styles.title}>
          {nodes === null ? '⌚ Recherche…' : nodes.length ? `⌚ ${nodes.join(', ')} connectée` : '⌚ Aucune montre connectée'}
        </Text>
        <Text style={styles.text}>
          L’appli FitTracker de la montre reçoit les stats du jour, l’eau et tes séances prêtes, et t’offre un minuteur de repos au
          poignet. Les verres d’eau ajoutés sur la montre arrivent ici automatiquement.
        </Text>
        <Button label="Synchroniser maintenant" variant="secondary" small onPress={check} style={styles.btn} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '700', fontSize: 15 },
  text: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  btn: { marginTop: spacing.sm, alignSelf: 'flex-start' },
});
