import { useEffect } from 'react';
import { Platform } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DashboardScreen from '../screens/DashboardScreen';
import ProductsScreen from '../screens/ProductsScreen';
import POSScreen from '../screens/POSScreen';
import StockScreen from '../screens/StockScreen';
import MoreScreen from '../screens/MoreScreen';
import { colors } from '../theme/colors';
import { tap } from '../utils/haptics';
import { useResponsive } from '../hooks/useResponsive';
import type { AppStackParamList, MainTabParamList } from './types';
import { refreshSubscriptionLock, setRenewHandler } from '../subscription/lock';
import { useOrders } from '../orders/OrdersProvider';

const Tab = createBottomTabNavigator<MainTabParamList>();

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

const TABS: Array<{ name: keyof MainTabParamList; label: string; icon: IconName; iconOn: IconName; component: React.ComponentType }> = [
  { name: 'Accueil', label: 'Accueil', icon: 'home-outline', iconOn: 'home', component: DashboardScreen },
  { name: 'Produits', label: 'Produits', icon: 'package-variant', iconOn: 'package-variant-closed', component: ProductsScreen },
  { name: 'Caisse', label: 'Caisse', icon: 'cash-register', iconOn: 'cash-register', component: POSScreen },
  { name: 'Stock', label: 'Stock', icon: 'warehouse', iconOn: 'warehouse', component: StockScreen },
  { name: 'Plus', label: 'Plus', icon: 'dots-grid', iconOn: 'view-grid', component: MoreScreen },
];

export default function MainTabNavigator() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const insets = useSafeAreaInsets();
  const { isTablet } = useResponsive();
  const { pendingCount } = useOrders();

  useEffect(() => {
    void refreshSubscriptionLock();
    setRenewHandler(() => navigation.navigate('Subscription'));
    return () => setRenewHandler(null);
  }, [navigation]);

  // La barre respecte l'encoche / la barre de geste (iPhone, Android plein écran).
  const bottom = Math.max(insets.bottom, Platform.OS === 'web' ? 6 : 8);

  return (
    <Tab.Navigator
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        headerShown: false,
        // Changement d'onglet fluide (léger glissement + fondu).
        animation: 'shift',
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarLabelPosition: isTablet ? 'beside-icon' : 'below-icon',
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 58 + bottom,
          paddingBottom: bottom,
          paddingTop: 6,
          elevation: 12,
        },
        tabBarLabelStyle: { fontSize: 11.5, fontWeight: '700' },
        tabBarAllowFontScaling: false,
      }}
    >
      {TABS.map((tab) => (
        <Tab.Screen
          key={tab.name}
          name={tab.name}
          component={tab.component}
          options={{
            tabBarLabel: tab.label,
            tabBarAccessibilityLabel: tab.name === 'Plus' && pendingCount
              ? `Onglet ${tab.label}, ${pendingCount} commande(s) en ligne à traiter`
              : `Onglet ${tab.label}`,
            tabBarBadge: tab.name === 'Plus' && pendingCount ? (pendingCount > 9 ? '9+' : pendingCount) : undefined,
            tabBarBadgeStyle: { backgroundColor: colors.coral, color: '#fff', fontSize: 10, fontWeight: '800' },
            tabBarIcon: ({ color, focused, size }) => (
              <MaterialCommunityIcons name={focused ? tab.iconOn : tab.icon} size={size} color={color} />
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  );
}
