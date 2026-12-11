export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  ResetPassword: { uid: string; token: string; email?: string };
};

export type MainTabParamList = {
  Accueil: undefined;
  Produits: undefined;
  Caisse: undefined;
  Stock: undefined;
  Plus: undefined;
};

export type AppStackParamList = {
  MainTabs: undefined;
  ProductCreate: undefined;
  ProductEdit: { productId: number };
  ProductImport: undefined;
  Customers: undefined;
  Suppliers: undefined;
  Purchases: undefined;
  Expenses: undefined;
  Reports: undefined;
  SalesHistory: undefined;
  Subscription: undefined;
  Profile: undefined;
  Users: undefined;
  Sites: undefined;
  OnlineShop: undefined;
  Categories: undefined;
  Scan: undefined;
  Labels: undefined;
  Traceability: undefined;
  StockRequests: undefined;
  ShopOrders: undefined;
  ShopOrderDetail: { orderId: number };
  Assistant: undefined;
};
