import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { TextInput } from 'react-native-paper';
import Page, { PageHeader } from '../components/ui/Page';
import { Button, Chip, ChipRow, EmptyState, LoadingView, Notice, Segmented } from '../components/ui/kit';
import { Field, FormSection, SwitchRow } from '../components/ui/forms';
import PickerField from '../components/ui/PickerField';
import OperatorLogo from '../components/brand/OperatorLogo';
import { OPERATORS, countryInfo, knownCountry, mobileMoneyFor } from '../payments/operators';
import { fetchCompany } from '../api/company';
import {
  fetchOnlineShop,
  removeOnlineShopImage,
  shopPublicLink,
  updateOnlineShop,
  uploadOnlineShopImage,
  type OnlineShop,
  type PaymentTiming,
} from '../api/sites';
import { getApiErrorMessage } from '../api/errors';
import { API_BASE_URL } from '../config/api';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import { confirmAsync } from '../utils/alert';
import { pickPhotos } from '../utils/pickImage';
import { error as hapticError, success as hapticSuccess, tap } from '../utils/haptics';

const COLOR_PRESETS = ['#0E8A9A', '#1565C0', '#4F46E5', '#7C3AED', '#DB2777', '#DC2626', '#EA580C', '#CA8A04', '#16A34A', '#0B2A3A', '#111827', '#78350F'];
const HOURS_PRESETS = ['Lun–Sam · 8h–20h', 'Tous les jours · 8h–22h', 'Lun–Ven · 9h–18h', '24h/24'];
const BLUR_STEPS = [0, 4, 8, 12, 16, 20];
const OVERLAY_STEPS = [0, 20, 35, 50, 65, 80];

type Form = {
  enabled: boolean;
  name: string;
  description: string;
  primary_color: string;
  secondary_color: string;
  phone: string;
  whatsapp: string;
  address: string;
  maps_url: string;
  hours: string;
  social_facebook: string;
  social_instagram: string;
  social_tiktok: string;
  show_prices: boolean;
  show_stock: boolean;
  payment_timing: PaymentTiming;
  wave_number: string;
  orange_money_number: string;
  mobile_money_operator: string;
  mobile_money_number: string;
  accept_cod: boolean;
  accept_wave: boolean;
  accept_orange_money: boolean;
  terms_of_sale: string;
  return_policy: string;
  cover_blur: number;
  cover_overlay: number;
};

function toForm(s: OnlineShop): Form {
  return {
    enabled: s.enabled,
    name: s.name || '',
    description: s.description || '',
    primary_color: s.primary_color || '#0E8A9A',
    secondary_color: s.secondary_color || '#0B2A3A',
    phone: s.phone || '',
    whatsapp: s.whatsapp || '',
    address: s.address || '',
    maps_url: s.maps_url || '',
    hours: s.hours || '',
    social_facebook: s.social_facebook || '',
    social_instagram: s.social_instagram || '',
    social_tiktok: s.social_tiktok || '',
    show_prices: s.show_prices,
    show_stock: s.show_stock,
    payment_timing: s.payment_timing || 'on_delivery',
    wave_number: s.wave_number || '',
    orange_money_number: s.orange_money_number || '',
    mobile_money_operator: s.mobile_money_operator || '',
    mobile_money_number: s.mobile_money_number || '',
    accept_cod: s.accept_cod !== false,
    accept_wave: Boolean(s.accept_wave),
    accept_orange_money: Boolean(s.accept_orange_money),
    terms_of_sale: s.terms_of_sale || '',
    return_policy: s.return_policy || '',
    cover_blur: Number(s.cover_blur || 0),
    cover_overlay: Number(s.cover_overlay ?? 35),
  };
}

function mediaUrl(url?: string | null) {
  if (!url) return undefined;
  if (/^(https?:|file:|data:|blob:)/.test(url)) return url;
  return `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${url.startsWith('/') ? '' : '/'}${url}`;
}

const phoneOk = (v: string) => !v.trim() || v.replace(/\D/g, '').length >= 8;

function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.colors}>
        {COLOR_PRESETS.map((c) => {
          const on = c.toLowerCase() === value.toLowerCase();
          return (
            <Pressable
              key={c}
              onPress={() => { tap(); onChange(c); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`Couleur ${c}`}
              style={[styles.swatch, { backgroundColor: c }, on && styles.swatchOn]}
            >
              {on ? <MaterialCommunityIcons name="check" size={18} color="#fff" /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Réglages complets de la boutique en ligne (identiques à la version web). */
export default function OnlineShopScreen() {
  const [shop, setShop] = useState<OnlineShop | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<null | 'logo' | 'cover_image'>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await fetchOnlineShop();
      setShop(s);
      setForm(toForm(s));
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Impossible de charger la boutique.') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // Seuls les opérateurs du pays de l'entreprise sont proposés.
  const [countryCode, setCountryCode] = useState('');
  useEffect(() => { fetchCompany().then((c) => setCountryCode(knownCountry(c.country))).catch(() => undefined); }, []);
  const country = countryInfo(countryCode);
  const waveHere = country.operators.includes('wave');
  const orangeHere = country.operators.includes('orange_money');
  const otherOperators = mobileMoneyFor(country.code).filter((c) => c !== 'orange_money');

  const dirty = useMemo(() => Boolean(shop && form && JSON.stringify(toForm(shop)) !== JSON.stringify(form)), [shop, form]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const errors = useMemo(() => {
    if (!form) return {} as Record<string, string>;
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Le nom de la boutique est obligatoire.';
    if (!phoneOk(form.phone)) e.phone = 'Numéro incomplet.';
    if (!phoneOk(form.whatsapp)) e.whatsapp = 'Numéro incomplet.';
    const wave = waveHere && form.accept_wave;
    const orange = orangeHere && form.accept_orange_money;
    const other = Boolean(form.mobile_money_operator && form.mobile_money_number.trim());
    if (wave && !form.wave_number.trim()) e.wave_number = 'Indiquez le numéro Wave qui reçoit les paiements.';
    if (orange && !form.orange_money_number.trim()) e.orange_money_number = 'Indiquez le numéro Orange Money.';
    if (!form.accept_cod && !wave && !orange && !other) e.accept = 'Activez au moins un moyen de paiement.';
    if (form.payment_timing === 'before_delivery' && !wave && !orange && !other) {
      e.payment_timing = 'Le paiement avant livraison demande un numéro Mobile Money.';
    }
    return e;
  }, [form, waveHere, orangeHere]);

  const save = async () => {
    if (!form) return;
    if (Object.keys(errors).length) {
      hapticError();
      setMessage({ tone: 'error', text: 'Certains champs sont à corriger avant d’enregistrer.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updateOnlineShop({
        ...form,
        // Opérateurs absents du pays : désactivés sur la boutique.
        accept_wave: waveHere && form.accept_wave,
        accept_orange_money: orangeHere && form.accept_orange_money,
      } as unknown as Partial<OnlineShop>);
      setShop(updated);
      setForm(toForm(updated));
      hapticSuccess();
      setMessage({ tone: 'success', text: 'Boutique enregistrée.' });
    } catch (err) {
      hapticError();
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Enregistrement impossible. Réessayez.') });
    } finally {
      setSaving(false);
    }
  };

  const upload = async (field: 'logo' | 'cover_image') => {
    const [photo] = await pickPhotos({ square: field === 'logo' });
    if (!photo) return;
    setUploading(field);
    try {
      const updated = await uploadOnlineShopImage(field, photo);
      setShop(updated);
      hapticSuccess();
      setMessage({ tone: 'success', text: field === 'logo' ? 'Logo enregistré.' : 'Photo de couverture enregistrée.' });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Envoi de l’image impossible.') });
    } finally {
      setUploading(null);
    }
  };

  const removeImage = async (field: 'logo' | 'cover_image') => {
    const ok = await confirmAsync(field === 'logo' ? 'Retirer le logo ?' : 'Retirer la couverture ?', 'Vous pourrez en ajouter une autre à tout moment.', 'Retirer', true);
    if (!ok) return;
    try {
      setShop(await removeOnlineShopImage(field));
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err) });
    }
  };

  if (loading) return <Page header={<PageHeader title="Boutique en ligne" />} scroll={false}><LoadingView /></Page>;
  if (!shop || !form || shop.feature_available === false || !shop.id) {
    return (
      <Page header={<PageHeader title="Boutique en ligne" />}>
        <EmptyState
          icon="storefront-outline"
          title="Boutique en ligne non incluse"
          message="La boutique en ligne (votre propre lien, paiement Wave / Orange Money, commandes WhatsApp) n’est pas incluse dans votre pack actuel."
        />
      </Page>
    );
  }

  const link = shopPublicLink(shop);
  const cover = mediaUrl(shop.cover_image);
  const logo = mediaUrl(shop.logo_url || shop.logo);

  const copyLink = async () => {
    await Clipboard.setStringAsync(link);
    hapticSuccess();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Page
      keyboard
      header={(
        <PageHeader
          title="Boutique en ligne"
          subtitle={form.enabled ? 'En ligne · visible par vos clients' : 'Hors ligne · invisible'}
          actions={[
            { icon: 'open-in-new', label: 'Voir ma boutique', onPress: () => void Linking.openURL(link) },
            { icon: 'share-variant', label: 'Partager le lien', onPress: () => void Share.share({ message: `Découvrez notre boutique : ${link}` }) },
          ]}
        />
      )}
      footer={dirty ? (
        <>
          <Button label="Annuler" variant="outline" onPress={() => setForm(toForm(shop))} />
          <Button label="Enregistrer" icon="check" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />
        </>
      ) : undefined}
    >
      {message ? <View style={{ marginBottom: spacing.md }}><Notice tone={message.tone} message={message.text} /></View> : null}

      {/* Aperçu */}
      <View style={[styles.preview, shadow(2)]}>
        {cover ? (
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} blurRadius={form.cover_blur / 2} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: form.secondary_color }]} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(11,18,32,${(cover ? form.cover_overlay : 20) / 100})` }]} />
        <View style={styles.previewRow}>
          <View style={[styles.logo, { borderColor: form.primary_color }]}>
            {logo ? <Image source={{ uri: logo }} style={styles.logoImg} /> : <MaterialCommunityIcons name="storefront" size={26} color={form.primary_color} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.previewName} numberOfLines={1}>{form.name || 'Ma boutique'}</Text>
            <View style={styles.status}>
              <View style={[styles.dot, { backgroundColor: form.enabled ? '#22C55E' : '#F59E0B' }]} />
              <Text style={styles.statusText}>{form.enabled ? 'Ouverte' : 'Fermée'}</Text>
            </View>
          </View>
        </View>
        {form.description ? <Text style={styles.previewDesc} numberOfLines={2}>{form.description}</Text> : null}
      </View>

      {/* Lien */}
      <View style={styles.linkBox}>
        <MaterialCommunityIcons name="link-variant" size={20} color={colors.primary} />
        <Text style={styles.linkText} numberOfLines={1} selectable>{link}</Text>
        <Pressable onPress={() => void copyLink()} accessibilityRole="button" accessibilityLabel="Copier le lien" hitSlop={8} style={styles.copy}>
          <MaterialCommunityIcons name={copied ? 'check' : 'content-copy'} size={18} color={copied ? colors.success : colors.primaryDark} />
          <Text style={[styles.copyText, copied && { color: colors.success }]}>{copied ? 'Copié' : 'Copier'}</Text>
        </Pressable>
      </View>

      <View style={styles.enable}>
        <SwitchRow
          icon="power"
          title="Boutique ouverte"
          description={form.enabled ? 'Les clients peuvent commander' : 'Votre lien n’est plus accessible aux clients'}
          value={form.enabled}
          onValueChange={(v) => set('enabled', v)}
        />
      </View>

      <FormSection icon="storefront-outline" title="Identité" summary="Nom, description, logo et couleurs" defaultOpen>
        <View style={styles.imageRow}>
          <View style={styles.logoLarge}>
            {logo ? <Image source={{ uri: logo }} style={styles.logoImg} /> : <MaterialCommunityIcons name="image-outline" size={28} color={colors.textSubtle} />}
          </View>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Text style={styles.label}>Logo · format carré conseillé</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              <Button size="sm" variant="secondary" icon="upload" label={shop.logo ? 'Changer' : 'Ajouter'} loading={uploading === 'logo'} onPress={() => void upload('logo')} />
              {shop.logo ? <Button size="sm" variant="danger" label="Retirer" onPress={() => void removeImage('logo')} /> : null}
            </View>
          </View>
        </View>
        <Field label="Nom affiché" required value={form.name} onChangeText={(v) => set('name', v)} error={errors.name} />
        <Field
          label="Description"
          value={form.description}
          onChangeText={(v) => set('description', v.slice(0, 300))}
          multiline
          numberOfLines={3}
          helper={`${form.description.length}/300 · affichée sous le nom dans la bannière`}
        />
        <ColorPicker label="Couleur principale · boutons, prix, badges" value={form.primary_color} onChange={(c) => set('primary_color', c)} />
        <ColorPicker label="Couleur secondaire · fonds et dégradés" value={form.secondary_color} onChange={(c) => set('secondary_color', c)} />
      </FormSection>

      <FormSection icon="image-area" title="Photo de couverture" summary={cover ? 'Personnalisée' : 'Une photo de votre devanture ou de vos produits'}>
        <View style={styles.coverBox}>
          {cover ? (
            <>
              <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} blurRadius={form.cover_blur / 2} />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(11,18,32,${form.cover_overlay / 100})` }]} />
            </>
          ) : (
            <MaterialCommunityIcons name="image-plus" size={36} color={colors.textSubtle} />
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.md }}>
          <Button variant="secondary" icon="upload" label={cover ? 'Changer la photo' : 'Choisir une photo'} loading={uploading === 'cover_image'} onPress={() => void upload('cover_image')} style={{ flex: 1 }} />
          {cover ? <Button variant="danger" icon="trash-can-outline" label="Retirer" onPress={() => void removeImage('cover_image')} /> : null}
        </View>
        {cover ? (
          <>
            <Text style={styles.label}>Flou</Text>
            <ChipRow style={{ marginBottom: spacing.md }}>
              {BLUR_STEPS.map((v) => <Chip key={v} label={v === 0 ? 'Aucun' : String(v)} selected={form.cover_blur === v} onPress={() => set('cover_blur', v)} />)}
            </ChipRow>
            <Text style={styles.label}>Assombrissement (lisibilité du texte)</Text>
            <ChipRow>
              {OVERLAY_STEPS.map((v) => <Chip key={v} label={`${v} %`} selected={form.cover_overlay === v} onPress={() => set('cover_overlay', v)} />)}
            </ChipRow>
          </>
        ) : null}
      </FormSection>

      <FormSection icon="card-account-phone-outline" title="Contact & adresse" summary={[form.phone, form.hours].filter(Boolean).join(' · ') || 'Pour que vos clients vous trouvent'}>
        <Field label="Téléphone" keyboardType="phone-pad" value={form.phone} onChangeText={(v) => set('phone', v)} error={errors.phone} left={<TextInput.Icon icon="phone-outline" />} />
        <Field
          label="WhatsApp"
          keyboardType="phone-pad"
          value={form.whatsapp}
          onChangeText={(v) => set('whatsapp', v)}
          error={errors.whatsapp}
          left={<TextInput.Icon icon="whatsapp" color="#25D366" />}
          helper="Bouton « Commander sur WhatsApp » de la boutique."
        />
        {form.phone && !form.whatsapp ? (
          <Button size="sm" variant="ghost" icon="content-copy" label="Utiliser le même numéro que le téléphone" onPress={() => set('whatsapp', form.phone)} style={{ alignSelf: 'flex-start', marginTop: -spacing.sm, marginBottom: spacing.sm }} />
        ) : null}
        <Field label="Horaires" value={form.hours} onChangeText={(v) => set('hours', v)} containerStyle={{ marginBottom: 6 }} />
        <ChipRow style={{ marginBottom: spacing.md }}>
          {HOURS_PRESETS.map((h) => <Chip key={h} label={h} selected={form.hours === h} onPress={() => set('hours', h)} />)}
        </ChipRow>
        <Field label="Adresse" value={form.address} onChangeText={(v) => set('address', v)} placeholder="Quartier, rue, repère…" />
        <Field label="Lien Google Maps" value={form.maps_url} onChangeText={(v) => set('maps_url', v)} autoCapitalize="none" keyboardType="url" helper="Dans Google Maps : Partager → Copier le lien." />
      </FormSection>

      <FormSection icon="share-variant-outline" title="Réseaux sociaux" summary="Facultatif">
        <Field label="Facebook" value={form.social_facebook} onChangeText={(v) => set('social_facebook', v)} autoCapitalize="none" placeholder="facebook.com/maboutique" left={<TextInput.Icon icon="facebook" color="#1877F2" />} />
        <Field label="Instagram" value={form.social_instagram} onChangeText={(v) => set('social_instagram', v)} autoCapitalize="none" placeholder="instagram.com/maboutique" left={<TextInput.Icon icon="instagram" color="#E4405F" />} />
        <Field label="TikTok" value={form.social_tiktok} onChangeText={(v) => set('social_tiktok', v)} autoCapitalize="none" placeholder="tiktok.com/@maboutique" left={<TextInput.Icon icon="music-note" />} />
      </FormSection>

      <FormSection
        icon="cash-multiple"
        title="Paiement des clients"
        summary={[
          form.accept_cod && 'Espèces',
          waveHere && form.accept_wave && 'Wave',
          orangeHere && form.accept_orange_money && 'Orange Money',
          form.mobile_money_operator && form.mobile_money_number && OPERATORS[form.mobile_money_operator as keyof typeof OPERATORS]?.label,
        ].filter(Boolean).join(' · ') || 'Aucun moyen actif'}
      >
        <Text style={styles.label}>Moment du paiement</Text>
        <Segmented
          value={form.payment_timing}
          onChange={(v) => set('payment_timing', v)}
          options={[
            { value: 'on_delivery', label: 'Livraison' },
            { value: 'before_delivery', label: 'Avant' },
            { value: 'both', label: 'Au choix' },
          ]}
        />
        {errors.payment_timing ? <Text style={styles.error}>{errors.payment_timing}</Text> : null}
        <View style={{ height: spacing.md }} />
        <SwitchRow leading={<View style={styles.cod}><MaterialCommunityIcons name="cash" size={22} color={colors.success} /></View>} title="Espèces à la livraison" description="Le livreur encaisse à la remise." value={form.accept_cod} onValueChange={(v) => set('accept_cod', v)} />
        {waveHere ? <SwitchRow leading={<OperatorLogo code="wave" size={34} />} title="Wave" description="Le client envoie le montant sur votre numéro Wave." value={form.accept_wave} onValueChange={(v) => set('accept_wave', v)} /> : null}
        {waveHere && form.accept_wave ? <Field label="Numéro Wave" keyboardType="phone-pad" value={form.wave_number} onChangeText={(v) => set('wave_number', v)} error={errors.wave_number} /> : null}
        {orangeHere ? <SwitchRow leading={<OperatorLogo code="orange_money" size={34} />} title="Orange Money" description="Le client envoie le montant sur votre numéro Orange Money." value={form.accept_orange_money} onValueChange={(v) => set('accept_orange_money', v)} /> : null}
        {orangeHere && form.accept_orange_money ? <Field label="Numéro Orange Money" keyboardType="phone-pad" value={form.orange_money_number} onChangeText={(v) => set('orange_money_number', v)} error={errors.orange_money_number} /> : null}
        {otherOperators.length ? (
        <>
        <Text style={[styles.label, { marginTop: spacing.md }]}>Autre Mobile Money · {country.flag} {country.name}</Text>
        <PickerField
          label="Opérateur"
          placeholder="MTN, Moov, Free, Airtel…"
          value={form.mobile_money_operator || null}
          onChange={(v) => set('mobile_money_operator', (v || '') as string)}
          allowClear
          options={otherOperators.map((code) => ({
            value: code,
            label: OPERATORS[code].label,
            subtitle: country.name,
            leading: <OperatorLogo code={code} size={40} />,
          }))}
        />
        {form.mobile_money_operator ? (
          <Field
            label={`Numéro ${OPERATORS[form.mobile_money_operator as keyof typeof OPERATORS]?.label || 'Mobile Money'}`}
            keyboardType="phone-pad"
            value={form.mobile_money_number}
            onChangeText={(v) => set('mobile_money_number', v)}
          />
        ) : null}
        </>
        ) : null}
        {errors.accept ? <Text style={styles.error}>{errors.accept}</Text> : null}
      </FormSection>

      <FormSection icon="tune-variant" title="Affichage" summary="Ce que la boutique montre sur chaque produit">
        <SwitchRow title="Afficher les prix" description="Désactivé : les prix sont donnés sur demande." value={form.show_prices} onValueChange={(v) => set('show_prices', v)} />
        <SwitchRow title="Afficher le stock" description="Indique « En stock », « Plus que 2 »…" value={form.show_stock} onValueChange={(v) => set('show_stock', v)} />
      </FormSection>

      <FormSection icon="gavel" title="Conditions" summary="Facultatif · règles de vente et de retour">
        <Field label="Conditions de vente" value={form.terms_of_sale} onChangeText={(v) => set('terms_of_sale', v)} multiline numberOfLines={4} />
        <Field label="Politique de retour" value={form.return_policy} onChangeText={(v) => set('return_policy', v)} multiline numberOfLines={4} />
      </FormSection>

      {shop.fulfillment_branch_name ? (
        <Text style={styles.footnote}>Les commandes sont préparées par : {shop.fulfillment_branch_name}</Text>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  cod: { width: 34, height: 34, borderRadius: 9, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center' },
  label: { ...type.caption, color: colors.textMuted, marginBottom: spacing.sm },
  error: { ...type.small, color: colors.error, marginTop: spacing.xs },
  preview: { height: 170, borderRadius: radius.xl, overflow: 'hidden', padding: spacing.md, justifyContent: 'flex-end', marginBottom: spacing.md },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: { width: 52, height: 52, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 2, overflow: 'hidden' },
  logoImg: { width: '100%', height: '100%' },
  previewName: { color: '#fff', fontSize: 20, fontWeight: '800' },
  previewDesc: { color: 'rgba(255,255,255,0.85)', marginTop: spacing.sm, fontSize: 13 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  linkBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, paddingHorizontal: spacing.md,
    borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md,
  },
  linkText: { flex: 1, fontSize: 14, color: colors.text, fontWeight: '600' },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 6 },
  copyText: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
  enable: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, marginBottom: spacing.sm + 4 },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  logoLarge: { width: 72, height: 72, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  swatchOn: { borderWidth: 3, borderColor: '#fff', ...shadow(2) },
  coverBox: { height: 150, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  footnote: { ...type.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
});
