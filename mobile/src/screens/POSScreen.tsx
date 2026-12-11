import { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import OperatorLogo from '../components/brand/OperatorLogo';
import { OPERATORS, mobileMoneyFor, type OperatorCode } from '../payments/operators';
import { useCompanyCountry } from '../utils/companyCountry';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Page, { PageHeader } from '../components/ui/Page';
import { Avatar, Badge, Button, Chip, ChipRow, EmptyState, ListItem, LoadingView, Notice, SearchField, Segmented } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import Sheet from '../components/ui/Sheet';
import BarcodeScanner from '../components/BarcodeScanner';
import OfflineBanner from '../components/OfflineBanner';
import { fetchProducts, type Product } from '../api/auth';
import { fetchCustomers, type Customer } from '../api/customers';
import { closeCashRegister, fetchCashRegisters, openCashRegister, type CashRegister } from '../api/cashRegisters';
import { fetchProductByBarcode } from '../api/products';
import { checkoutSale, fetchBranches, fetchSaleReceipt } from '../api/sales';
import { fetchWarehouses } from '../api/stock';
import { getApiErrorMessage } from '../api/errors';
import { cacheCatalog, cachePosContext, enqueueOfflineSale, loadCachedCatalog, loadPosContext } from '../offline/storage';
import { buildOfflineSaleFromCart, isOnline } from '../offline/sync';
import { API_BASE_URL } from '../config/api';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import { assertWritable } from '../subscription/lock';
import { tierProgress, unitPriceForQty, wholesaleTiers } from '../utils/pricing';
import { formatMoney, formatNumber } from '../utils/format';
import { Alert } from '../utils/alert';
import { error as hapticError, impact, success as hapticSuccess, tap } from '../utils/haptics';
import { useResponsive } from '../hooks/useResponsive';

type CartLine = { product: Product; quantity: number };
type PayMethod = 'cash' | 'mobile_money';

function imageUrl(image: string | null | undefined) {
  if (!image) return undefined;
  if (/^(https?:|file:|data:|blob:)/.test(image)) return image;
  return `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${image.startsWith('/') ? '' : '/'}${image}`;
}

/** Montants rapides proposés pour l'encaissement en espèces. */
function quickAmounts(total: number) {
  const out = new Set<number>([Math.ceil(total)]);
  for (const step of [500, 1000, 2000, 5000, 10000]) {
    const v = Math.ceil(total / step) * step;
    if (v > total) out.add(v);
  }
  return Array.from(out).sort((a, b) => a - b).slice(0, 4);
}

export default function POSScreen() {
  const insets = useSafeAreaInsets();
  const { isTablet, columns } = useResponsive();
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [warehouseId, setWarehouseId] = useState<number | null>(null);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [registerId, setRegisterId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [scanner, setScanner] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<PayMethod>('cash');
  const companyCountry = useCompanyCountry();
  const [received, setReceived] = useState('');
  /** Opérateur Mobile Money choisi au comptoir (Wave, Orange, MTN…) : simple mode d'encaissement. */
  const [operator, setOperator] = useState<OperatorCode | null>(null);
  /** Remise manuelle du caissier (montant ou %), enregistrée dans l'historique de la vente. */
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountMode, setDiscountMode] = useState<'amount' | 'percent'>('amount');
  const [discountText, setDiscountText] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [registerBusy, setRegisterBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await loadCachedCatalog();
      if (!cancelled && cached.length) {
        setProducts(cached as Product[]);
        setLoading(false);
        const ctx = await loadPosContext();
        if (ctx) {
          setBranchId(ctx.branchId);
          setWarehouseId(ctx.warehouseId);
          setRegisterId(ctx.cashRegisterId);
        }
      }
      try {
        const [productData, branches, warehouses, customerData, regs] = await Promise.all([
          fetchProducts(), fetchBranches(), fetchWarehouses(), fetchCustomers().catch(() => []), fetchCashRegisters().catch(() => []),
        ]);
        if (cancelled) return;
        setProducts(productData);
        setCustomers(customerData);
        setRegisters(regs);
        const nextBranch = branches[0]?.id || null;
        setBranchId(nextBranch);
        const wh = warehouses.find((w) => w.is_default) || warehouses[0];
        setWarehouseId(wh?.id || null);
        const openReg = regs.find((r) => r.is_open);
        if (openReg) setRegisterId(openReg.id);
        void cacheCatalog(productData.map((p) => ({
          id: p.id, name: p.name, sku: p.sku, sale_price: p.sale_price,
          wholesale_price: p.wholesale_price, wholesale_min_qty: p.wholesale_min_qty, wholesale_tiers: p.wholesale_tiers,
          image: p.image, barcodes: p.barcodes, total_stock: p.total_stock, category_name: p.category_name,
        })));
        void cachePosContext({ branchId: nextBranch, warehouseId: wh?.id || null, cashRegisterId: openReg?.id || null });
      } catch {
        if (!cancelled && !cached.length) Alert.alert('Connexion', 'Impossible de charger le catalogue et aucune copie hors ligne n’est disponible.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => { if (p.category_name) set.add(p.category_name); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category && p.category_name !== category) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q)
        || p.sku?.toLowerCase().includes(q)
        || p.barcodes?.some((b) => b.code.includes(q));
    });
  }, [products, search, category]);

  const lineTotal = (l: CartLine) => l.quantity * unitPriceForQty(l.product, l.quantity);
  const total = cart.reduce((s, l) => s + lineTotal(l), 0);
  const retailTotal = cart.reduce((s, l) => s + l.quantity * Number(l.product.sale_price || 0), 0);
  const savings = Math.max(0, retailTotal - total);
  const itemCount = cart.reduce((s, l) => s + l.quantity, 0);
  const qtyInCart = (id: number) => cart.find((l) => l.product.id === id)?.quantity || 0;
  const customer = customers.find((c) => c.id === customerId);
  const discountValue = Number(discountText || 0);
  const discount = Math.min(
    total,
    Math.max(0, Math.round(discountMode === 'percent' ? (total * Math.min(discountValue, 100)) / 100 : discountValue)),
  );
  const toPay = Math.max(0, total - discount);
  const mmOperators = mobileMoneyFor(companyCountry);
  const register = registers.find((r) => r.id === registerId);
  const registerOpen = Boolean(register?.is_open);

  const addToCart = (product: Product, qty = 1) => {
    if (!assertWritable()) return;
    impact();
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + qty } : l));
      return [...prev, { product, quantity: qty }];
    });
  };

  const setQty = (productId: number, quantity: number) => {
    tap();
    setCart((prev) => prev
      .map((l) => (l.product.id === productId ? { ...l, quantity: Math.max(0, quantity) } : l))
      .filter((l) => l.quantity > 0));
  };

  const resolveBarcode = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    const local = products.find((p) => p.barcodes?.some((b) => b.code === trimmed) || p.sku === trimmed);
    if (local) {
      addToCart(local);
      setSearch('');
      return;
    }
    try {
      addToCart(await fetchProductByBarcode(trimmed));
      setSearch('');
    } catch {
      hapticError();
      Alert.alert('Produit introuvable', `Aucun produit pour le code ${trimmed}.`);
    }
  };

  /** Douchette USB / Bluetooth (mode clavier) ou Entrée après saisie. */
  const submitSearch = async () => {
    const value = search.trim();
    if (!value) return;
    if (filtered.length === 1) {
      addToCart(filtered[0]);
      setSearch('');
      return;
    }
    if (/^[0-9A-Za-z\-_.]{4,}$/.test(value)) await resolveBarcode(value);
  };

  const resetSale = () => {
    setCart([]);
    setCustomerId(null);
    setReceived('');
    setOperator(null);
    setDiscountOpen(false);
    setDiscountText('');
    setDiscountReason('');
    setPayOpen(false);
    setCartOpen(false);
  };

  const printReceipt = async (saleId: number) => {
    try {
      const receipt = await fetchSaleReceipt(saleId);
      await Print.printAsync({ html: receipt.html });
    } catch {
      Alert.alert('Ticket', 'Impression indisponible. La vente est bien enregistrée.');
    }
  };

  const saveOffline = async () => {
    if (!branchId) return;
    const sale = buildOfflineSaleFromCart({
      branchId, warehouseId, customerId, cashRegisterId: registerId, cart,
      paymentMethod: payMethod, paymentOperator: operator, discount, discountReason: discountReason.trim(),
    });
    await enqueueOfflineSale(sale);
    hapticSuccess();
    resetSale();
    Alert.alert('Vente enregistrée hors ligne', `${formatMoney(sale.local_total)} · elle sera synchronisée au retour du réseau.`);
  };

  const checkout = async () => {
    if (!assertWritable()) return;
    if (!branchId || !cart.length) return;
    if (payMethod === 'mobile_money' && !operator) {
      hapticError();
      Alert.alert('Mobile Money', 'Choisissez l’opérateur utilisé par le client (Wave, Orange Money, MTN…).');
      return;
    }
    setProcessing(true);
    try {
      // Le Mobile Money est encaissé directement par le client sur son téléphone :
      // la caisse ne fait qu'enregistrer le mode de paiement, même hors connexion.
      if (!(await isOnline())) {
        await saveOffline();
        return;
      }
      const sale = await checkoutSale({
        branch_id: branchId,
        warehouse_id: warehouseId || undefined,
        customer_id: customerId || undefined,
        cash_register_id: registerId || undefined,
        payment_method: payMethod,
        payment_operator: payMethod === 'mobile_money' && operator ? operator : undefined,
        discount_amount: discount ? String(discount) : undefined,
        discount_reason: discount ? discountReason.trim() || undefined : undefined,
        items: cart.map((l) => ({
          product_id: l.product.id,
          quantity: String(l.quantity),
          unit_price: String(unitPriceForQty(l.product, l.quantity)),
        })),
      });
      hapticSuccess();
      const change = Number(received || 0) - Number(sale.total || toPay);
      const paidWith = payMethod === 'mobile_money' && operator ? OPERATORS[operator].label : 'Espèces';
      const discountLine = discount ? `\nRemise : ${formatMoney(discount)}${discountReason.trim() ? ` (${discountReason.trim()})` : ''}` : '';
      resetSale();
      Alert.alert(
        'Vente encaissée ✅',
        `${sale.reference} · ${formatMoney(sale.total)} · ${paidWith}${discountLine}${payMethod === 'cash' && change > 0 ? `\nMonnaie à rendre : ${formatMoney(change)}` : ''}`,
        [
          { text: 'Terminer', style: 'cancel' },
          { text: 'Imprimer le ticket', onPress: () => void printReceipt(sale.id) },
        ],
      );
    } catch (err) {
      const noResponse = !(err as { response?: unknown }).response;
      if (noResponse) {
        await saveOffline();
        return;
      }
      hapticError();
      Alert.alert('Vente impossible', getApiErrorMessage(err, 'Vente impossible.'));
    } finally {
      setProcessing(false);
    }
  };

  const openRegister = async () => {
    const reg = registers[0];
    if (!reg) return;
    setRegisterBusy(true);
    try {
      const updated = await openCashRegister(reg.id, openingBalance || '0');
      setRegisters((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setRegisterId(updated.id);
      setOpeningBalance('');
      hapticSuccess();
    } catch (err) {
      Alert.alert('Ouverture impossible', getApiErrorMessage(err));
    } finally {
      setRegisterBusy(false);
    }
  };

  const closeRegister = () => {
    if (!register) return;
    Alert.alert('Clôturer la caisse ?', 'Le récapitulatif de la session sera calculé.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Clôturer',
        style: 'destructive',
        onPress: async () => {
          try {
            const result = await closeCashRegister(register.id, String(total));
            Alert.alert('Caisse clôturée', `Ventes de la session : ${formatMoney(result.session_sales_total)}`);
            setRegisterId(null);
            setRegisters(await fetchCashRegisters());
          } catch (err) {
            Alert.alert('Clôture impossible', getApiErrorMessage(err));
          }
        },
      },
    ]);
  };

  const visibleCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    const list = q ? customers.filter((c) => c.name.toLowerCase().includes(q) || c.phone?.includes(q)) : customers;
    return list.slice(0, 50);
  }, [customers, customerSearch]);

  if (loading) {
    return <Page header={<PageHeader title="Caisse" back={false} />} scroll={false}><LoadingView label="Préparation de la caisse…" /></Page>;
  }

  const productTile = ({ item }: { item: Product }) => {
    const inCart = qtyInCart(item.id);
    const img = imageUrl(item.image);
    const tiers = wholesaleTiers(item);
    const stock = Number(item.total_stock ?? 0);
    const out = item.total_stock != null && stock <= 0;
    return (
      <Pressable
        onPress={() => addToCart(item)}
        onLongPress={() => { if (inCart) setQty(item.id, 0); }}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${formatMoney(item.sale_price)}${inCart ? `, ${inCart} dans le panier` : ''}`}
        accessibilityHint="Ajoute une unité au panier"
        style={({ pressed }) => [styles.tile, inCart > 0 && styles.tileOn, pressed && styles.pressed]}
      >
        <View style={styles.tileImage}>
          {img ? (
            <Image source={{ uri: img }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <MaterialCommunityIcons name="package-variant" size={30} color={colors.primary} />
          )}
          {inCart > 0 ? (
            <View style={styles.tileQty}><Text style={styles.tileQtyText}>{inCart}</Text></View>
          ) : null}
          {tiers.length ? (
            <View style={styles.tileTag}><Text style={styles.tileTagText}>Gros</Text></View>
          ) : null}
        </View>
        <View style={styles.tileBody}>
          <Text style={styles.tileName} numberOfLines={2} maxFontSizeMultiplier={1.3}>{item.name}</Text>
          <View style={styles.tileFoot}>
            <Text style={styles.tilePrice} maxFontSizeMultiplier={1.3}>{formatMoney(item.sale_price)}</Text>
            {out ? <Text style={styles.tileOut}>Rupture</Text> : null}
          </View>
        </View>
      </Pressable>
    );
  };

  const cartLines = (
    <>
      {cart.length === 0 ? (
        <EmptyState compact icon="cart-outline" title="Panier vide" message="Touchez un produit ou scannez un code-barres pour l’ajouter." />
      ) : cart.map((l) => {
        const unit = unitPriceForQty(l.product, l.quantity);
        const retail = Number(l.product.sale_price || 0);
        const tiers = wholesaleTiers(l.product).filter((t) => t.unit_price < retail);
        const { next } = tierProgress(tiers, l.quantity);
        return (
          <View key={l.product.id} style={styles.line}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.lineName} numberOfLines={2}>{l.product.name}</Text>
              <Text style={styles.lineUnit}>
                {formatMoney(unit)} / u
                {unit < retail ? <Text style={styles.lineDeal}>  · prix de gros</Text> : null}
              </Text>
              {next ? (
                <Pressable onPress={() => setQty(l.product.id, next.min_qty)} accessibilityRole="button" hitSlop={6}>
                  <Text style={styles.lineNudge}>+{formatNumber(next.min_qty - l.quantity)} pour {formatMoney(next.unit_price)}/u →</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.stepper}>
              <Pressable onPress={() => setQty(l.product.id, l.quantity - 1)} accessibilityRole="button" accessibilityLabel={`Retirer un ${l.product.name}`} style={styles.stepBtn}>
                <MaterialCommunityIcons name={l.quantity === 1 ? 'trash-can-outline' : 'minus'} size={18} color={l.quantity === 1 ? colors.error : colors.text} />
              </Pressable>
              <TextInput
                value={String(l.quantity)}
                onChangeText={(v) => {
                  const n = Number(v.replace(/[^0-9]/g, ''));
                  if (Number.isFinite(n)) setCart((prev) => prev.map((x) => (x.product.id === l.product.id ? { ...x, quantity: n } : x)));
                }}
                onBlur={() => setCart((prev) => prev.filter((x) => x.quantity > 0))}
                keyboardType="number-pad"
                selectTextOnFocus
                accessibilityLabel={`Quantité de ${l.product.name}`}
                style={styles.stepInput}
              />
              <Pressable onPress={() => setQty(l.product.id, l.quantity + 1)} accessibilityRole="button" accessibilityLabel={`Ajouter un ${l.product.name}`} style={styles.stepBtn}>
                <MaterialCommunityIcons name="plus" size={18} color={colors.text} />
              </Pressable>
            </View>
            <Text style={styles.lineTotal}>{formatMoney(lineTotal(l))}</Text>
          </View>
        );
      })}
    </>
  );

  const cartSummary = (
    <View style={styles.summary}>
      <Pressable onPress={() => setCustomerOpen(true)} accessibilityRole="button" accessibilityLabel={customer ? `Client : ${customer.name}. Changer` : 'Choisir un client'} style={styles.customerRow}>
        {customer ? <Avatar name={customer.name} size={36} /> : (
          <View style={styles.customerIcon}><MaterialCommunityIcons name="account-plus-outline" size={20} color={colors.primary} /></View>
        )}
        <Text style={styles.customerText} numberOfLines={1}>{customer ? customer.name : 'Client de passage'}</Text>
        <Text style={styles.customerChange}>{customer ? 'Changer' : 'Choisir'}</Text>
      </Pressable>
      {savings > 0 ? (
        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>Économie prix de gros</Text>
          <Text style={[styles.sumValue, { color: colors.success }]}>-{formatMoney(savings)}</Text>
        </View>
      ) : null}
      <View style={styles.sumRow}>
        <Text style={styles.totalLabel}>Total · {formatNumber(itemCount)} article{itemCount > 1 ? 's' : ''}</Text>
        <Text style={styles.totalValue} accessibilityLabel={`Total ${formatMoney(total)}`}>{formatMoney(total)}</Text>
      </View>
      <Button
        label={`Encaisser ${formatMoney(total)}`}
        icon="cash-check"
        size="lg"
        disabled={!cart.length}
        onPress={() => { setPayMethod('cash'); setOperator(null); setReceived(''); setPayOpen(true); }}
      />
    </View>
  );

  const change = Number(received || 0) - toPay;

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader
          back={false}
          title="Caisse"
          subtitle={registerOpen ? `Ouverte depuis ${register?.opened_at?.slice(11, 16) || ''}` : 'Caisse fermée'}
          actions={[
            { icon: 'barcode-scan', label: 'Scanner un code-barres', onPress: () => setScanner(true) },
            { icon: customer ? 'account-check' : 'account-outline', label: 'Choisir le client', onPress: () => setCustomerOpen(true), color: customer ? colors.primary : undefined },
            ...(registerOpen ? [{ icon: 'lock-outline' as const, label: 'Clôturer la caisse', onPress: closeRegister }] : []),
          ]}
        >
          <SearchField
            value={search}
            onChangeText={setSearch}
            onSubmit={() => void submitSearch()}
            placeholder="Rechercher ou scanner (douchette)"
          />
          {categories.length ? (
            <ChipRow style={{ paddingTop: spacing.sm }}>
              <Chip label="Tous" selected={!category} onPress={() => setCategory(null)} />
              {categories.map((c) => <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />)}
            </ChipRow>
          ) : null}
        </PageHeader>
      )}
    >
      <OfflineBanner />
      {!registerOpen && registers.length > 0 ? (
        <View style={styles.registerCard}>
          <MaterialCommunityIcons name="cash-lock" size={22} color={colors.warning} />
          <TextInput
            value={openingBalance}
            onChangeText={(v) => setOpeningBalance(v.replace(/[^0-9]/g, ''))}
            placeholder="Fond de caisse (F)"
            placeholderTextColor={colors.textSubtle}
            keyboardType="number-pad"
            accessibilityLabel="Fond de caisse"
            style={styles.registerInput}
          />
          <Button label="Ouvrir" size="sm" icon="lock-open-variant-outline" onPress={() => void openRegister()} loading={registerBusy} />
        </View>
      ) : null}

      <View style={styles.split}>
        <View style={{ flex: 1 }}>
          <FlatList
            data={filtered}
            key={`cols-${isTablet ? columns - 1 : 2}`}
            numColumns={isTablet ? columns - 1 : 2}
            keyExtractor={(i) => String(i.id)}
            renderItem={productTile}
            columnWrapperStyle={{ gap: spacing.sm + 2 }}
            contentContainerStyle={[styles.grid, { paddingBottom: (isTablet ? spacing.lg : 120) }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={12}
            ListEmptyComponent={(
              <EmptyState
                icon={search ? 'magnify' : 'package-variant'}
                title={search ? 'Aucun produit trouvé' : 'Aucun produit'}
                message={search ? 'Vérifiez l’orthographe ou scannez le code-barres.' : 'Ajoutez des produits dans l’onglet Produits.'}
              />
            )}
          />
        </View>

        {isTablet ? (
          <View style={styles.sidePanel}>
            <Text style={styles.panelTitle} accessibilityRole="header">Panier</Text>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: spacing.md }}>{cartLines}</ScrollView>
            {cartSummary}
          </View>
        ) : null}
      </View>

      {/* Barre panier (téléphone) */}
      {!isTablet && cart.length > 0 ? (
        <Pressable
          onPress={() => { tap(); setCartOpen(true); }}
          accessibilityRole="button"
          accessibilityLabel={`Voir le panier, ${itemCount} articles, ${formatMoney(total)}`}
          style={({ pressed }) => [styles.cartBar, shadow(3), pressed && { opacity: 0.9 }]}
        >
          <View style={styles.cartCount}><Text style={styles.cartCountText}>{itemCount}</Text></View>
          <Text style={styles.cartBarText}>Voir le panier</Text>
          <Text style={styles.cartBarTotal}>{formatMoney(total)}</Text>
          <MaterialCommunityIcons name="chevron-up" size={22} color="#fff" />
        </Pressable>
      ) : null}

      <Sheet visible={cartOpen} title="Panier" subtitle={`${formatNumber(itemCount)} article${itemCount > 1 ? 's' : ''}`} onClose={() => setCartOpen(false)}>
        {cartLines}
        {cart.length ? (
          <>
            <View style={{ height: spacing.md }} />
            {cartSummary}
            <Button label="Vider le panier" variant="ghost" icon="cart-remove" onPress={() => { setCart([]); setCartOpen(false); }} style={{ marginTop: spacing.sm }} />
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={payOpen}
        title="Encaissement"
        subtitle={`${formatMoney(toPay)} · ${customer ? customer.name : 'client de passage'}`}
        onClose={() => setPayOpen(false)}
        footer={(
          <Button
            label={payMethod === 'mobile_money' && operator
              ? `Encaissé par ${OPERATORS[operator].label}`
              : `Valider la vente · ${formatMoney(toPay)}`}
            icon="check-circle-outline"
            size="lg"
            onPress={() => void checkout()}
            loading={processing}
            disabled={(payMethod === 'cash' && received !== '' && change < 0) || (payMethod === 'mobile_money' && !operator)}
            style={{ flex: 1 }}
          />
        )}
      >
        <Segmented
          value={payMethod}
          onChange={setPayMethod}
          options={[
            { value: 'cash', label: 'Espèces', icon: 'cash' },
            { value: 'mobile_money', label: 'Mobile Money', icon: 'cellphone' },
          ]}
          style={{ marginBottom: spacing.md }}
        />
        <View style={styles.payTotal}>
          <Text style={styles.payTotalLabel}>À payer</Text>
          <View style={{ alignItems: 'flex-end' }}>
            {discount ? <Text style={styles.payTotalOld}>{formatMoney(total)}</Text> : null}
            <Text style={styles.payTotalValue}>{formatMoney(toPay)}</Text>
          </View>
        </View>

        {/* Remise manuelle : client fidèle, connaissance, geste commercial… */}
        {!discountOpen && !discount ? (
          <Pressable onPress={() => setDiscountOpen(true)} accessibilityRole="button" style={styles.discountLink}>
            <MaterialCommunityIcons name="tag-outline" size={18} color={colors.primaryDark} />
            <Text style={styles.discountLinkText}>Ajouter une remise</Text>
          </Pressable>
        ) : (
          <View style={styles.discountBox}>
            <View style={styles.discountHead}>
              <MaterialCommunityIcons name="tag-outline" size={18} color={colors.primaryDark} />
              <Text style={styles.discountTitle}>Remise</Text>
              {discount ? <Badge label={`− ${formatMoney(discount)}`} tone="success" /> : null}
              <Pressable
                onPress={() => { setDiscountText(''); setDiscountReason(''); setDiscountOpen(false); }}
                accessibilityRole="button"
                accessibilityLabel="Retirer la remise"
                hitSlop={10}
                style={{ marginLeft: 'auto' }}
              >
                <MaterialCommunityIcons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            <Segmented
              value={discountMode}
              onChange={(m) => { setDiscountMode(m); setDiscountText(''); }}
              options={[
                { value: 'amount', label: 'Montant (F)' },
                { value: 'percent', label: 'Pourcentage (%)' },
              ]}
              style={{ marginBottom: spacing.sm }}
            />
            <Field
              label={discountMode === 'percent' ? 'Remise en %' : 'Montant de la remise'}
              keyboardType="number-pad"
              value={discountText}
              onChangeText={(v) => setDiscountText(v.replace(/[^0-9]/g, '').slice(0, discountMode === 'percent' ? 3 : 9))}
              suffix={discountMode === 'percent' ? '%' : 'F'}
            />
            {discountMode === 'percent' ? (
              <ChipRow style={{ marginBottom: spacing.sm }}>
                {[5, 10, 15, 20].map((p) => <Chip key={p} label={`${p} %`} selected={discountValue === p} onPress={() => setDiscountText(String(p))} />)}
              </ChipRow>
            ) : null}
            <ChipRow style={{ marginBottom: spacing.sm }}>
              {['Client fidèle', 'Connaissance', 'Geste commercial', 'Produit abîmé'].map((r) => (
                <Chip key={r} label={r} selected={discountReason === r} onPress={() => setDiscountReason(discountReason === r ? '' : r)} />
              ))}
            </ChipRow>
            <Field label="Motif (facultatif)" value={discountReason} onChangeText={setDiscountReason} placeholder={customer ? `Ex. ${customer.name}, client fidèle` : 'Ex. client fidèle'} />
          </View>
        )}
        {payMethod === 'cash' ? (
          <>
            <Field label="Montant reçu" keyboardType="number-pad" value={received} onChangeText={(v) => setReceived(v.replace(/[^0-9]/g, ''))} suffix="F" />
            <ChipRow style={{ marginBottom: spacing.md }}>
              {quickAmounts(total).map((a) => <Chip key={a} label={formatMoney(a)} selected={Number(received) === a} onPress={() => setReceived(String(a))} />)}
            </ChipRow>
            {received ? (
              <Notice
                tone={change >= 0 ? 'success' : 'error'}
                icon={change >= 0 ? 'cash-refund' : 'alert-circle'}
                message={change >= 0 ? `Monnaie à rendre : ${formatMoney(change)}` : `Il manque ${formatMoney(-change)}`}
              />
            ) : null}
          </>
        ) : (
          <View>
            <Text style={styles.mmText}>Le client a payé sur son téléphone : choisissez l’opérateur pour l’enregistrer.</Text>
            <View style={styles.opGrid}>
              {mmOperators.map((code) => {
                const on = operator === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => { tap(); setOperator(code); }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={OPERATORS[code].label}
                    style={[styles.opCard, on && styles.opCardOn]}
                  >
                    <OperatorLogo code={code} size={34} />
                    <Text style={[styles.opLabel, on && styles.opLabelOn]} numberOfLines={1}>{OPERATORS[code].label}</Text>
                    {on ? <MaterialCommunityIcons name="check-circle" size={18} color={colors.primary} style={styles.opCheck} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </Sheet>

      <Sheet visible={customerOpen} title="Client" onClose={() => setCustomerOpen(false)}>
        <SearchField value={customerSearch} onChangeText={setCustomerSearch} placeholder="Nom ou téléphone" style={{ marginBottom: spacing.sm }} />
        <ListItem icon="account-outline" iconColor={colors.textMuted} title="Client de passage" subtitle="Sans fiche client" onPress={() => { setCustomerId(null); setCustomerOpen(false); }} right={!customerId ? <Badge label="Actuel" tone="primary" /> : undefined} chevron={false} />
        {visibleCustomers.map((c) => (
          <ListItem
            key={c.id}
            avatar={c.name}
            title={c.name}
            subtitle={c.phone || c.email || undefined}
            onPress={() => { setCustomerId(c.id); setCustomerOpen(false); tap(); }}
            right={customerId === c.id ? <Badge label="Actuel" tone="primary" /> : undefined}
            chevron={false}
          />
        ))}
        {!visibleCustomers.length && customers.length ? <EmptyState compact icon="account-search" title="Aucun client trouvé" /> : null}
      </Sheet>

      <Modal visible={scanner} animationType="slide" onRequestClose={() => setScanner(false)}>
        <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: '#000' }}>
          <BarcodeScanner
            continuous
            onScan={(code) => { void resolveBarcode(code); }}
            onClose={() => setScanner(false)}
          />
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  mmBox: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, gap: spacing.sm },
  mmLogos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  mmText: { ...type.small, color: colors.textMuted },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  registerCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, margin: spacing.md, marginBottom: 0, padding: spacing.sm + 2,
    paddingLeft: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningSoft, borderWidth: 1, borderColor: `${colors.warning}33`,
  },
  registerInput: { flex: 1, minHeight: 44, fontSize: 15, color: colors.text, backgroundColor: colors.surface, borderRadius: radius.sm, paddingHorizontal: spacing.sm + 4 },
  split: { flex: 1, flexDirection: 'row' },
  grid: { padding: spacing.md, gap: spacing.sm + 2, flexGrow: 1 },
  tile: {
    flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', maxWidth: '100%',
  },
  tileOn: { borderColor: colors.primary, borderWidth: 2 },
  tileImage: { aspectRatio: 1.35, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  tileQty: {
    position: 'absolute', top: 8, right: 8, minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 6,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff',
  },
  tileQtyText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  tileTag: { position: 'absolute', left: 8, top: 8, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.success },
  tileTagText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  tileBody: { padding: spacing.sm + 2, gap: 4, flex: 1, justifyContent: 'space-between' },
  tileName: { fontSize: 14, fontWeight: '700', color: colors.text, lineHeight: 18 },
  tileFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tilePrice: { fontSize: 15, fontWeight: '800', color: colors.primaryDark },
  tileOut: { fontSize: 11, fontWeight: '800', color: colors.error },
  sidePanel: {
    width: 380, backgroundColor: colors.surface, borderLeftWidth: 1, borderLeftColor: colors.border, padding: spacing.md,
  },
  panelTitle: { ...type.title, color: colors.text, marginBottom: spacing.sm },
  line: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  lineName: { fontSize: 14, fontWeight: '700', color: colors.text },
  lineUnit: { fontSize: 12.5, color: colors.textMuted, marginTop: 2 },
  lineDeal: { color: colors.success, fontWeight: '800' },
  lineNudge: { fontSize: 12, color: colors.warning, fontWeight: '700', marginTop: 3 },
  lineTotal: { minWidth: 76, textAlign: 'right', fontSize: 14, fontWeight: '800', color: colors.text },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  stepBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  // Largeur fixe : sur le web (PWA Windows) un TextInput prend sinon ~170 px et écrase le nom du produit.
  stepInput: { width: 48, textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.text, paddingVertical: 4 },
  summary: { gap: spacing.sm + 2, paddingTop: spacing.sm },
  payTotalOld: { fontSize: 13, color: colors.textMuted, textDecorationLine: 'line-through', fontWeight: '600' },
  discountLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: spacing.sm, marginBottom: spacing.sm },
  discountLinkText: { fontSize: 14, fontWeight: '800', color: colors.primaryDark },
  discountBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, backgroundColor: colors.surface },
  discountHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  discountTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  opGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  opCard: {
    width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.sm + 2, borderRadius: radius.md,
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface,
  },
  opCardOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  opLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  opLabelOn: { color: colors.primaryDark },
  opCheck: { position: 'absolute', top: 4, right: 4 },
  customerRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, minHeight: 52, paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.md, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border,
  },
  customerIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  customerText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  customerChange: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
  sumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sumLabel: { ...type.small, color: colors.textMuted },
  sumValue: { fontSize: 14, fontWeight: '800' },
  totalLabel: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  totalValue: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  cartBar: {
    position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.md, minHeight: 60, borderRadius: radius.lg,
    backgroundColor: colors.secondary, flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingHorizontal: spacing.md,
  },
  cartCount: { minWidth: 32, height: 32, borderRadius: 16, paddingHorizontal: 6, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  cartCountText: { color: '#fff', fontWeight: '800' },
  cartBarText: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '700' },
  cartBarTotal: { color: '#fff', fontSize: 17, fontWeight: '800' },
  payTotal: { alignItems: 'center', paddingVertical: spacing.md, marginBottom: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt },
  payTotalLabel: { ...type.caption, color: colors.textMuted, textTransform: 'uppercase' },
  payTotalValue: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: -0.8 },
});
