import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Container, Skeleton, Snackbar, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import {
  createShopOrder,
  fetchShopByCode,
  fetchShopBySlug,
  fetchShopProduct,
  fetchShopProducts,
  lookupShopProduct,
  trackShopOrder,
  type ShopInfo,
  type ShopOrderResult,
  type ShopProduct,
} from '../api/shop';
import { getApiErrorCode, getApiErrorMessage } from '../api/client';
import ShopShell from '../components/shop/ShopShell';
import ShopNavTabs from '../components/shop/ShopNavTabs';
import ShopCatalog, { ShopCatalogSkeleton } from '../components/shop/ShopCatalog';
import ShopProductDialog from '../components/shop/ShopProductDialog';
import ShopQuickOrder from '../components/shop/ShopQuickOrder';
import ShopTracking from '../components/shop/ShopTracking';
import {
  ShopCartDialog,
  ShopCheckoutDialog,
  ShopFloatingCartFab,
  ShopMobileCartBar,
  ShopOrderSuccessDialog,
  type CheckoutForm,
} from '../components/shop/ShopCartDialogs';
import { unitPrice, availablePaymentMethods, maxOrderQty } from '../components/shop/utils';
import { shopPrimary } from '../components/shop/shopTheme';
import { useLocale } from '../locale/useLocale';

/** Panier gardé dans le navigateur : il survit à un retour arrière, un rechargement
 *  ou un passage par l'application de paiement (Wave, Orange Money…). */
const CART_TTL_MS = 7 * 24 * 3600 * 1000;
const cartKey = (slug: string) => `stokeya.shopCart.${slug}`;

interface SavedCart {
  at: number;
  cart: Record<number, number>;
  products: Record<number, ShopProduct>;
  options: Record<number, Record<string, string>>;
  form?: Partial<CheckoutForm>;
}

function loadCart(slug: string): SavedCart | null {
  try {
    const raw = window.localStorage.getItem(cartKey(slug));
    if (!raw) return null;
    const data = JSON.parse(raw) as SavedCart;
    if (!data || typeof data !== 'object' || Date.now() - (data.at || 0) > CART_TTL_MS) return null;
    return {
      at: data.at,
      cart: data.cart && typeof data.cart === 'object' ? data.cart : {},
      products: data.products && typeof data.products === 'object' ? data.products : {},
      options: data.options && typeof data.options === 'object' ? data.options : {},
      form: data.form && typeof data.form === 'object' ? data.form : undefined,
    };
  } catch {
    return null;
  }
}

function saveCart(slug: string, data: Omit<SavedCart, 'at'> | null) {
  try {
    if (!data) window.localStorage.removeItem(cartKey(slug));
    else window.localStorage.setItem(cartKey(slug), JSON.stringify({ ...data, at: Date.now() }));
  } catch {
    /* stockage plein ou désactivé : le panier reste au moins en mémoire */
  }
}

const checkoutEmpty: CheckoutForm = {
  customer_name: '',
  customer_phone: '',
  customer_address: '',
  city: '',
  delivery_method: 'delivery',
  payment_method: 'cod',
  payment_reference: '',
  notes: '',
};

export default function ShopPage() {
  const { tr, version } = useLocale();
  void version;
  const navigate = useNavigate();
  const { slug, code, productId: productIdParam } = useParams<{
    slug?: string;
    code?: string;
    productId?: string;
  }>();
  const linkedProductId = Number(productIdParam || 0) || null;
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [shopClosed, setShopClosed] = useState(false);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  /** Catalogue complet (non filtré) : sert à la bannière d'accueil. */
  const [allProducts, setAllProducts] = useState<ShopProduct[]>([]);
  const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [qtys, setQtys] = useState<Record<number, number>>({});
  const [cart, setCart] = useState<Record<number, number>>({});
  const [cartProducts, setCartProducts] = useState<Record<number, ShopProduct>>({});
  const [cartOptions, setCartOptions] = useState<Record<number, Record<string, string>>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState(checkoutEmpty);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [orderResult, setOrderResult] = useState<ShopOrderResult | null>(null);
  const [quickCode, setQuickCode] = useState('');
  const [quickQty, setQuickQty] = useState('1');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [trackRef, setTrackRef] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackResult, setTrackResult] = useState<ShopOrderResult | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [toast, setToast] = useState<{ text: string; warn?: boolean } | null>(null);
  const filtersTouched = useRef(false);
  /** Le panier enregistré n'est réécrit qu'une fois restauré (sinon on l'effacerait au chargement). */
  const [cartReady, setCartReady] = useState(false);

  const primary = shopPrimary(shop?.primary_color);

  useEffect(() => {
    setLoading(true);
    setCartReady(false);
    setShopError(null);
    setShopClosed(false);
    setSelectedProduct(null);
    const loader = slug ? fetchShopBySlug(slug) : code ? fetchShopByCode(code) : Promise.reject(new Error('missing'));
    loader
      .then(async (s) => {
        setShop(s);
        const list = await fetchShopProducts(s.slug);
        setProducts(list);
        setAllProducts(list);
        const used = new Map<number, { id: number; name: string }>();
        list.forEach((p) => {
          if (p.category_id && p.category_name) {
            used.set(p.category_id, { id: p.category_id, name: p.category_name });
          }
        });
        setCategories(
          Array.from(used.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
        );
        const init: Record<number, number> = {};
        list.forEach((p) => { init[p.id] = 1; });
        setQtys(init);

        // Panier précédent : on le reprend avec les prix et stocks à jour.
        const saved = loadCart(s.slug);
        if (saved) {
          const fresh = new Map(list.map((p) => [p.id, p]));
          const nextCart: Record<number, number> = {};
          const nextProducts: Record<number, ShopProduct> = {};
          Object.entries(saved.cart).forEach(([id, qty]) => {
            const pid = Number(id);
            const product = fresh.get(pid) || saved.products[pid];
            const q = Math.floor(Number(qty) || 0);
            if (!product || q <= 0) return;
            const capped = Math.min(q, maxOrderQty(product));
            if (capped <= 0) return;
            nextCart[pid] = capped;
            nextProducts[pid] = product;
          });
          setCart(nextCart);
          setCartProducts(nextProducts);
          setCartOptions(saved.options || {});
          if (saved.form) setCheckoutForm((f) => ({ ...f, ...saved.form }));
        }
        setCartReady(true);
      })
      .catch((err) => {
        const closed = getApiErrorCode(err) === 'shop_closed'
          || /boutique fermée/i.test(getApiErrorMessage(err, ''));
        setShopClosed(closed);
        setShopError(getApiErrorMessage(
          err,
          closed
            ? tr('Boutique fermée. Veuillez contacter le vendeur.')
            : tr('Boutique introuvable ou indisponible.'),
        ));
      })
      .finally(() => setLoading(false));
  }, [slug, code, tr]);

  useEffect(() => {
    if (!shop) return;
    // Le chargement initial récupère déjà le catalogue complet : inutile de le refaire.
    if (!filtersTouched.current && !search && categoryId === '') return;
    filtersTouched.current = true;
    setCatalogLoading(true);
    const t = setTimeout(() => {
      fetchShopProducts(shop.slug, search, categoryId || undefined).then((list) => {
        setProducts(list);
        setQtys((prev) => {
          const next = { ...prev };
          list.forEach((p) => { if (next[p.id] == null) next[p.id] = 1; });
          return next;
        });
      }).catch(() => undefined).finally(() => setCatalogLoading(false));
    }, 250);
    return () => { clearTimeout(t); };
  }, [search, categoryId, shop]);

  useEffect(() => {
    if (!linkedProductId) {
      setSelectedProduct(null);
      return;
    }
    if (!shop || loading) return;
    let cancelled = false;
    setTab(0);
    const openFromListOrApi = async () => {
      const found = products.find((p) => p.id === linkedProductId);
      if (found) {
        if (!cancelled) {
          setSelectedProduct(found);
          setQtys((q) => ({ ...q, [found.id]: q[found.id] || 1 }));
        }
        return;
      }
      try {
        const detail = await fetchShopProduct(shop.slug, linkedProductId);
        if (cancelled) return;
        setSelectedProduct(detail);
        setQtys((q) => ({ ...q, [detail.id]: q[detail.id] || 1 }));
      } catch (err) {
        if (cancelled) return;
        // Lien vers un produit retiré : on reste sur la boutique au lieu d'afficher une erreur.
        setToast({ text: getApiErrorMessage(err, tr('Ce produit n’est plus disponible.')), warn: true });
        navigate(slug ? `/shop/${shop.slug}` : `/s/${code}`, { replace: true });
      }
    };
    void openFromListOrApi();
    return () => { cancelled = true; };
    // Intentionally omit `products` to avoid reopening on every catalog refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop?.slug, linkedProductId, loading, tr]);

  useEffect(() => {
    if (!shop || !cartReady) return;
    const hasItems = Object.values(cart).some((q) => q > 0);
    const { payment_reference: _ref, ...form } = checkoutForm;
    void _ref;
    saveCart(shop.slug, hasItems || form.customer_name || form.customer_phone
      ? { cart, products: cartProducts, options: cartOptions, form }
      : null);
  }, [shop, cartReady, cart, cartProducts, cartOptions, checkoutForm]);

  /* Bouton « retour » du téléphone : il ferme le panier / la validation au lieu de quitter
   * la boutique (ce qui faisait perdre la commande en cours). */
  const overlayOpen = cartOpen || checkoutOpen;
  const overlayPushed = useRef(false);
  const submittingRef = useRef(false);
  submittingRef.current = submitting;
  useEffect(() => {
    if (overlayOpen && !overlayPushed.current) {
      window.history.pushState({ ...(window.history.state || {}), shopOverlay: true }, '');
      overlayPushed.current = true;
    } else if (!overlayOpen && overlayPushed.current) {
      overlayPushed.current = false;
      window.history.back();
    }
  }, [overlayOpen]);
  useEffect(() => {
    const onPop = () => {
      if (!overlayPushed.current) return;
      if (submittingRef.current) {
        // Envoi en cours : on reste sur la validation.
        window.history.pushState({ ...(window.history.state || {}), shopOverlay: true }, '');
        return;
      }
      overlayPushed.current = false;
      setCheckoutOpen(false);
      setCartOpen(false);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const productById = (id: number) => cartProducts[id]
    || products.find((p) => p.id === id)
    || allProducts.find((p) => p.id === id);

  const shopBasePath = shop
    ? (slug ? `/shop/${shop.slug}` : code ? `/s/${code}` : `/shop/${shop.slug}`)
    : '';

  const openProduct = (product: ShopProduct) => {
    setSelectedProduct(product);
    setQtys((q) => ({ ...q, [product.id]: q[product.id] || 1 }));
    if (shopBasePath) {
      navigate(`${shopBasePath}/p/${product.id}`, { replace: false });
    }
  };

  const closeProduct = () => {
    setSelectedProduct(null);
    if (shopBasePath && linkedProductId) {
      navigate(shopBasePath, { replace: true });
    }
  };

  const lines = useMemo(() => (
    Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const pid = Number(id);
        const product = cartProducts[pid] || products.find((p) => p.id === pid);
        return product ? { product, qty } : null;
      })
      .filter(Boolean) as Array<{ product: ShopProduct; qty: number }>
  ), [cart, cartProducts, products]);

  const cartCount = lines.reduce((s, l) => s + l.qty, 0);
  const subtotalHt = lines.reduce((s, l) => s + unitPrice(l.product, l.qty) * l.qty, 0);
  const taxTotal = lines.reduce((s, l) => {
    const ht = unitPrice(l.product, l.qty) * l.qty;
    return s + ht * (Number(l.product.tax_rate || 0) / 100);
  }, 0);
  const grandTotal = subtotalHt + taxTotal;

  const stockLimitText = (max: number) => (max <= 0
    ? tr('Ce produit est en rupture de stock.')
    : max === 1
      ? tr('Stock limité : il ne reste qu’un seul article.')
      : `${tr('Stock limité : il ne reste que')} ${max} ${tr('articles.')}`);

  const addToCart = (product: ShopProduct, qty?: number, selections?: Record<string, string>) => {
    const want = Math.max(1, qty ?? qtys[product.id] ?? 1);
    const max = maxOrderQty(product);
    const already = cart[product.id] || 0;
    const room = Math.max(0, max - already);
    if (room <= 0) {
      setToast({
        text: max > 0 ? `${tr('Tout le stock disponible est déjà dans votre panier')} (${max}).` : stockLimitText(0),
        warn: true,
      });
      return;
    }
    const q = Math.min(want, room);
    setCartProducts((prev) => ({ ...prev, [product.id]: product }));
    setCart((prev) => ({ ...prev, [product.id]: (prev[product.id] || 0) + q }));
    if (selections && Object.keys(selections).length > 0) {
      setCartOptions((prev) => ({ ...prev, [product.id]: selections }));
    }
    setQtys((prev) => ({ ...prev, [product.id]: 1 }));
    setToast(q < want
      ? { text: stockLimitText(max), warn: true }
      : { text: `${product.name} — ${tr('ajouté au panier')}` });
  };

  const setCartQty = (productId: number, qty: number) => {
    const product = productById(productId);
    const max = product ? maxOrderQty(product) : Infinity;
    const next = Math.max(0, Math.min(Math.floor(qty) || 0, max));
    if (qty > max) setToast({ text: stockLimitText(max), warn: true });
    setCart((prev) => ({ ...prev, [productId]: next }));
  };


  const addQuick = async () => {
    if (!shop || !quickCode.trim()) return;
    setQuickError(null);
    try {
      const product = await lookupShopProduct(shop.slug, quickCode.trim());
      addToCart(product, Math.max(1, Number(quickQty) || 1));
      setQuickCode('');
      setQuickQty('1');
    } catch (err) {
      setQuickError(getApiErrorMessage(err));
    }
  };

  const openCheckout = () => {
    if (!shop) return;
    const methods = availablePaymentMethods(shop);
    // On garde ce que le client a déjà saisi (nom, téléphone, adresse…).
    setCheckoutForm((f) => (methods.some((m) => m.value === f.payment_method)
      ? f
      : { ...f, payment_method: methods[0]?.value || 'cod' }));
    setSubmitError(null);
    setCheckoutOpen(true);
  };

  const submitOrder = async () => {
    if (!shop) return;
    setSubmitError(null);
    if (!checkoutForm.customer_name || !checkoutForm.customer_phone) {
      setSubmitError(tr('Nom et téléphone sont obligatoires.'));
      return;
    }
    if (checkoutForm.delivery_method === 'delivery' && !checkoutForm.customer_address) {
      setSubmitError(tr('Indiquez une adresse de livraison.'));
      return;
    }
    if (
      checkoutForm.payment_method !== 'cod'
      && shop.payment_timing === 'before_delivery'
      && !checkoutForm.payment_reference.trim()
    ) {
      setSubmitError(tr('Indiquez la référence de votre paiement mobile.'));
      return;
    }
    const over = lines.find((l) => l.qty > maxOrderQty(l.product));
    if (over) {
      setSubmitError(`${over.product.name} : ${stockLimitText(maxOrderQty(over.product))}`);
      return;
    }
    setSubmitting(true);
    try {
      const result = await createShopOrder(shop.slug, {
        customer_name: checkoutForm.customer_name,
        customer_phone: checkoutForm.customer_phone,
        customer_address: checkoutForm.customer_address || undefined,
        city: checkoutForm.city || undefined,
        delivery_method: checkoutForm.delivery_method,
        payment_method: checkoutForm.payment_method,
        payment_reference: checkoutForm.payment_reference || undefined,
        notes: checkoutForm.notes || undefined,
        items: lines.map((l) => ({
          product_id: l.product.id,
          quantity: l.qty,
          unit_price: unitPrice(l.product, l.qty),
          options: cartOptions[l.product.id] || undefined,
        })),
      });
      setOrderResult(result);
      setCart({});
      setCartProducts({});
      setCartOptions({});
      setCheckoutOpen(false);
      setCartOpen(false);
      // Coordonnées gardées pour la prochaine commande ; le reste repart à zéro.
      setCheckoutForm((f) => ({
        ...checkoutEmpty,
        customer_name: f.customer_name,
        customer_phone: f.customer_phone,
        customer_address: f.customer_address,
        city: f.city,
      }));
    } catch (err) {
      setSubmitError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const doTrack = async () => {
    setTrackError(null);
    try {
      setTrackResult(await trackShopOrder(trackRef, trackPhone));
    } catch (err) {
      setTrackResult(null);
      setTrackError(getApiErrorMessage(err));
    }
  };

  const goToTrack = (ref: string) => {
    setTrackRef(ref);
    setTab(2);
  };

  if (loading) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#F5F7F9' }}>
        <Box sx={{ bgcolor: '#fff', borderBottom: '1px solid #E3E8EC' }}>
          <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 } }}>
            <Stack direction="row" alignItems="center" spacing={1.25} sx={{ height: { xs: 60, md: 68 } }}>
              <Skeleton variant="circular" width={40} height={40} />
              <Box sx={{ flex: 1 }}><Skeleton width={160} height={22} /><Skeleton width={90} height={14} /></Box>
              <Skeleton variant="circular" width={36} height={36} />
            </Stack>
          </Container>
        </Box>
        <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pt: 2.5 }}>
          <Skeleton variant="rounded" height={140} sx={{ borderRadius: '18px', mb: 2 }} />
          <Skeleton variant="rounded" width={320} height={44} sx={{ borderRadius: 999, mb: 2.5 }} />
          <ShopCatalogSkeleton />
        </Container>
      </Box>
    );
  }
  if (shopClosed) {
    return (
      <Box sx={{
        display: 'flex',
        height: '100vh',
        alignItems: 'center',
        justifyContent: 'center',
        p: 3,
        bgcolor: '#F0F2F5',
      }}>
        <Box sx={{
          maxWidth: 440,
          textAlign: 'center',
          bgcolor: '#fff',
          borderRadius: '14px',
          px: 4,
          py: 5,
          boxShadow: '0 8px 32px rgba(11, 42, 58, 0.08)',
        }}>
          <StorefrontOutlinedIcon sx={{ fontSize: 56, color: 'text.disabled', mb: 1.5 }} />
          <Typography variant="h5" fontWeight={800} sx={{ mb: 1 }}>
            {tr('Boutique fermée')}
          </Typography>
          <Typography color="text.secondary">
            {tr('Boutique fermée. Veuillez contacter le vendeur.')}
          </Typography>
        </Box>
      </Box>
    );
  }
  if (shopError || !shop) {
    return (
      <Box sx={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', p: 2, bgcolor: '#F0F2F5' }}>
        <Alert severity="error" sx={{ maxWidth: 420, borderRadius: '10px' }}>{shopError || tr('Boutique introuvable.')}</Alert>
      </Box>
    );
  }

  return (
    <>
      <ShopShell
        shop={shop}
        cartCount={cartCount}
        search={search}
        onSearchChange={setSearch}
        onCartOpen={() => setCartOpen(true)}
        showSearch={tab === 0}
        nav={<ShopNavTabs value={tab} onChange={setTab} primary={primary} />}
        heroProducts={allProducts.filter((p) => p.image && p.in_stock !== false).slice(0, 3)}
        productCount={allProducts.length}
        categoryCount={categories.length}
      >
        {tab === 0 && (
          <ShopCatalog
            shop={shop}
            products={products}
            categories={categories}
            categoryId={categoryId}
            onCategoryChange={setCategoryId}
            qtys={qtys}
            onQtyChange={(id, qty) => setQtys((q) => ({ ...q, [id]: qty }))}
            onAddToCart={addToCart}
            onOpenProduct={openProduct}
            cartQtys={cart}
            onSetCartQty={setCartQty}
            loading={catalogLoading}
            search={search}
          />
        )}
        {tab === 1 && (
          <ShopQuickOrder
            shop={shop}
            lines={lines}
            quickCode={quickCode}
            quickQty={quickQty}
            quickError={quickError}
            subtotalHt={subtotalHt}
            taxTotal={taxTotal}
            grandTotal={grandTotal}
            onQuickCodeChange={setQuickCode}
            onQuickQtyChange={setQuickQty}
            onAddQuick={addQuick}
            onSetCartQty={setCartQty}
            onCheckout={openCheckout}
          />
        )}
        {tab === 2 && (
          <ShopTracking
            trackRef={trackRef}
            trackPhone={trackPhone}
            trackError={trackError}
            trackResult={trackResult}
            primary={primary}
            onRefChange={setTrackRef}
            onPhoneChange={setTrackPhone}
            onTrack={doTrack}
          />
        )}
      </ShopShell>

      <ShopMobileCartBar
        visible={cartCount > 0}
        cartCount={cartCount}
        grandTotal={grandTotal}
        primary={primary}
        onOpenCart={() => setCartOpen(true)}
      />

      <ShopFloatingCartFab
        visible={cartCount > 0}
        cartCount={cartCount}
        grandTotal={grandTotal}
        primary={primary}
        onOpenCart={() => setCartOpen(true)}
      />

      <ShopCartDialog
        open={cartOpen}
        lines={lines}
        cartOptions={cartOptions}
        subtotalHt={subtotalHt}
        taxTotal={taxTotal}
        grandTotal={grandTotal}
        totalQty={cartCount}
        primary={primary}
        onClose={() => setCartOpen(false)}
        onSetQty={setCartQty}
        onCheckout={() => { setCartOpen(false); openCheckout(); }}
      />

      <ShopCheckoutDialog
        open={checkoutOpen}
        shop={shop}
        form={checkoutForm}
        lines={lines}
        cartOptions={cartOptions}
        grandTotal={grandTotal}
        submitting={submitting}
        submitError={submitError}
        onClose={() => setCheckoutOpen(false)}
        onChange={setCheckoutForm}
        onSubmit={submitOrder}
      />

      <ShopOrderSuccessDialog
        order={orderResult}
        primary={primary}
        onClose={() => setOrderResult(null)}
        onTrack={goToTrack}
      />

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={toast?.warn ? 3200 : 1800}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        sx={{ top: { xs: 72, md: 84 } }}
      >
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{
            px: 2, py: 1.1, borderRadius: 999, bgcolor: '#0F1B24', color: '#fff',
            boxShadow: '0 10px 30px rgba(15,27,36,.28)', maxWidth: '92vw',
          }}
        >
          {toast?.warn
            ? <InfoOutlinedIcon sx={{ fontSize: 19, color: '#FBBF24' }} />
            : <CheckCircleIcon sx={{ fontSize: 19, color: '#4ADE80' }} />}
          <Typography sx={{ fontSize: '0.85rem', fontWeight: 600, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
            {toast?.text}
          </Typography>
        </Stack>
      </Snackbar>

      <ShopProductDialog
        open={Boolean(selectedProduct)}
        shop={shop}
        product={selectedProduct}
        qty={selectedProduct
          ? Math.max(1, Math.min(qtys[selectedProduct.id] || 1, maxOrderQty(selectedProduct) - (cart[selectedProduct.id] || 0)))
          : 1}
        inCart={selectedProduct ? (cart[selectedProduct.id] || 0) : 0}
        onQtyChange={(qty) => {
          if (!selectedProduct) return;
          setQtys((q) => ({ ...q, [selectedProduct.id]: qty }));
        }}
        onAddToCart={(selections) => {
          if (!selectedProduct) return;
          addToCart(selectedProduct, qtys[selectedProduct.id] || 1, selections);
          closeProduct();
        }}
        onClose={closeProduct}
      />
    </>
  );
}
