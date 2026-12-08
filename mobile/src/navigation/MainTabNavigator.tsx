import { useEffect } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DashboardScreen from '../screens/DashboardScreen';
import ProductsScreen from '../screens/ProductsScreen';
import POSScreen from '../screens/POSScreen';
import StockScreen from '../screens/StockScreen';
import MoreScreen from '../screens/MoreScreen';
import TabBar from './TabBar';
import type { AppStackParamList, MainTabParamList } from './types';
import { refreshSubscriptionLock, setRenewHandler } from '../subscription/lock';
import { useOrders } from '../orders/OrdersProvider';
import { useAppSelector } from '../store/hooks';
import { syncCompanyCountryOnce } from '../utils/companyCountry';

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
  const { pendingCount } = useOrders();
  const user = useAppSelector((st) => st.auth.user);

  useEffect(() => { void syncCompanyCountryOnce(user); }, [user]);

  useEffect(() => {
    void refreshSubscriptionLock();
    setRenewHandler(() => navigation.navigate('Subscription'));
    return () => setRenewHandler(null);
  }, [navigation]);

  const meta = Object.fromEntries(TABS.map((t) => [t.name, {
    label: t.label,
    icon: t.icon,
    iconOn: t.iconOn,
    primary: t.name === 'Caisse',
    badge: t.name === 'Plus' && pendingCount ? pendingCount : undefined,
  }]));

  return (
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} meta={meta} />}
      screenOptions={{
        headerShown: false,
        // Changement d'onglet fluide (léger glissement + fondu).
        animation: 'shift',
      }}
    >
      {TABS.map((tab) => (
        <Tab.Screen key={tab.name} name={tab.name} component={tab.component} options={{ tabBarLabel: tab.label }} />
      ))}
    </Tab.Navigator>
  );
}
