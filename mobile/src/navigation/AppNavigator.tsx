import { createNativeStackNavigator } from '@react-navigation/native-stack';
import MainTabNavigator from './MainTabNavigator';
import ProductFormScreen from '../screens/ProductFormScreen';
import ProductImportScreen from '../screens/ProductImportScreen';
import CustomersScreen from '../screens/CustomersScreen';
import SuppliersScreen from '../screens/SuppliersScreen';
import PurchasesScreen from '../screens/PurchasesScreen';
import ExpensesScreen from '../screens/ExpensesScreen';
import ReportsScreen from '../screens/ReportsScreen';
import SubscriptionScreen from '../screens/SubscriptionScreen';
import ProfileScreen from '../screens/ProfileScreen';
import UsersScreen from '../screens/UsersScreen';
import SitesScreen from '../screens/SitesScreen';
import OnlineShopScreen from '../screens/OnlineShopScreen';
import CategoriesScreen from '../screens/CategoriesScreen';
import ScanScreen from '../screens/ScanScreen';
import LabelsScreen from '../screens/LabelsScreen';
import TraceabilityScreen from '../screens/TraceabilityScreen';
import StockRequestsScreen from '../screens/StockRequestsScreen';
import ShopOrdersScreen from '../screens/ShopOrdersScreen';
import ShopOrderDetailScreen from '../screens/ShopOrderDetailScreen';
import SalesHistoryScreen from '../screens/SalesHistoryScreen';
import { OrdersProvider } from '../orders/OrdersProvider';
import AssistantScreen from '../screens/AssistantScreen';
import { colors } from '../theme/colors';
import type { AppStackParamList } from './types';

const Stack = createNativeStackNavigator<AppStackParamList>();

/** Toutes les pages utilisent l'en-tête unifié <PageHeader> (titre, retour, actions). */
export default function AppNavigator() {
  return (
    <OrdersProvider>
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: colors.background },
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="MainTabs" component={MainTabNavigator} />
      <Stack.Screen name="ProductCreate" component={ProductFormScreen} options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="ProductEdit" component={ProductFormScreen} />
      <Stack.Screen name="ProductImport" component={ProductImportScreen} />
      <Stack.Screen name="Customers" component={CustomersScreen} />
      <Stack.Screen name="Suppliers" component={SuppliersScreen} />
      <Stack.Screen name="Purchases" component={PurchasesScreen} />
      <Stack.Screen name="Expenses" component={ExpensesScreen} />
      <Stack.Screen name="Reports" component={ReportsScreen} />
      <Stack.Screen name="SalesHistory" component={SalesHistoryScreen} />
      <Stack.Screen name="Subscription" component={SubscriptionScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="Users" component={UsersScreen} />
      <Stack.Screen name="Sites" component={SitesScreen} />
      <Stack.Screen name="OnlineShop" component={OnlineShopScreen} />
      <Stack.Screen name="Categories" component={CategoriesScreen} />
      <Stack.Screen name="Scan" component={ScanScreen} />
      <Stack.Screen name="Labels" component={LabelsScreen} />
      <Stack.Screen name="Traceability" component={TraceabilityScreen} />
      <Stack.Screen name="StockRequests" component={StockRequestsScreen} />
      <Stack.Screen name="ShopOrders" component={ShopOrdersScreen} />
      <Stack.Screen name="ShopOrderDetail" component={ShopOrderDetailScreen} />
      <Stack.Screen name="Assistant" component={AssistantScreen} options={{ animation: 'slide_from_bottom' }} />
    </Stack.Navigator>
    </OrdersProvider>
  );
}
