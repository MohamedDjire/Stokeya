import { useEffect } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { Provider as PaperProvider, Portal } from 'react-native-paper';
import { Provider as ReduxProvider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { store } from './src/store';
import { useAppDispatch, useAppSelector } from './src/store/hooks';
import { keepSessionAlive } from './src/api/client';
import { bootstrapAuth } from './src/store/authSlice';
import { theme } from './src/theme';
import { colors } from './src/theme/colors';
import StokeyaLogo from './src/components/StokeyaLogo';
import ErrorBoundary from './src/components/ErrorBoundary';
import AuthNavigator from './src/navigation/AuthNavigator';
import AppNavigator from './src/navigation/AppNavigator';
import { flushPendingNavigation, navigationRef } from './src/navigation/ref';

// L'écran de démarrage natif reste affiché jusqu'à la restauration de la session.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: colors.primary, background: colors.background, card: colors.surface, text: colors.text, border: colors.border },
};

/** Liens profonds : stokeya://… et pages web (réinitialisation du mot de passe). */
const linking = {
  prefixes: ['stokeya://', 'https://stokeya.com', 'https://app.stokeya.com'],
  config: {
    screens: {
      ResetPassword: 'reset-password/:uid/:token',
      ShopOrderDetail: { path: 'orders/:orderId', parse: { orderId: Number } },
      ShopOrders: 'orders',
      Login: 'login',
      Register: 'register',
    },
  },
};

function RootNavigator() {
  const dispatch = useAppDispatch();
  const { isAuthenticated, isBootstrapping } = useAppSelector((s) => s.auth);

  useEffect(() => {
    dispatch(bootstrapAuth());
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void keepSessionAlive();
    });
    return () => sub.remove();
  }, [dispatch]);

  useEffect(() => {
    if (!isBootstrapping) SplashScreen.hideAsync().catch(() => undefined);
  }, [isBootstrapping]);

  if (isBootstrapping) {
    return (
      <View style={styles.boot} accessibilityRole="progressbar" accessibilityLabel="Chargement de Stokeya">
        <StatusBar style="light" />
        <StokeyaLogo size={64} light tagline="Stock, caisse et boutique en ligne" />
        <ActivityIndicator size="large" color="#FFFFFF" style={{ marginTop: 32 }} />
      </View>
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={flushPendingNavigation}
      theme={navTheme}
      linking={linking}
      documentTitle={{ formatter: (options, route) => `${options?.title ?? route?.name ?? 'Accueil'} · Stokeya` }}
      fallback={<View style={styles.boot}><MaterialCommunityIcons name="warehouse" size={48} color="#fff" /></View>}
    >
      <StatusBar style="dark" />
      {isAuthenticated ? <AppNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ReduxProvider store={store}>
        <PaperProvider theme={theme} settings={{ icon: (props) => <MaterialCommunityIcons {...props} /> }}>
          <ErrorBoundary>
            <Portal.Host>
              <View style={styles.root}>
                <RootNavigator />
              </View>
            </Portal.Host>
          </ErrorBoundary>
        </PaperProvider>
      </ReduxProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, ...(Platform.OS === 'web' ? { minHeight: '100%' as never } : null) },
  boot: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.secondary },
});

