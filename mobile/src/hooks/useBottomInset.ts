import { Dimensions, Platform, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Hauteur réservée en bas de l'écran (barre de navigation Android, barre de geste iPhone).
 *
 * Sur certains Android (boutons ◁ ○ □, surcouches constructeur), la zone de sécurité
 * renvoie 0 alors que la barre système recouvre le bas de l'app : on estime alors sa
 * hauteur à partir de la différence écran / fenêtre, avec un minimum confortable.
 */
export function useBottomInset(min = 0): number {
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'android') return Math.max(insets.bottom, min);
  const screen = Dimensions.get('screen').height;
  const window = Dimensions.get('window').height;
  const status = StatusBar.currentHeight || 0;
  const navGuess = Math.max(0, Math.round(screen - window - status));
  // Aucune info fiable (souvent en plein écran « edge-to-edge ») : on réserve la hauteur
  // d'une barre à 3 boutons Android (48 dp) plutôt que de risquer des boutons masqués.
  const guess = insets.bottom > 0 ? insets.bottom : navGuess > 0 && navGuess < 80 ? navGuess : 48;
  return Math.max(guess, min);
}
