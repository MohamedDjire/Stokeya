/**
 * Base de connaissances de l'assistant Stokeya + moteur de réponse local.
 * Aucun service externe : tout tourne dans le navigateur / l'app.
 * Fichier partagé : une copie identique vit dans mobile/src/assistant/knowledge.ts.
 */

export interface AssistantAction {
  label: string;
  /** Route web (ex. /products) */
  path?: string;
  /** Écran mobile (ex. ProductCreate) */
  screen?: string;
  /** Lien externe (WhatsApp, mail) */
  href?: string;
}

export interface KnowledgeEntry {
  id: string;
  topic: string;
  question: string;
  /** Mots-clés / expressions (sans accents, minuscules) */
  keywords: string[];
  /** Réponse : paragraphes séparés par \n, étapes préfixées par "1. " etc. */
  answer: string;
  actions?: AssistantAction[];
  related?: string[];
}

export const SUPPORT = {
  whatsapp: 'https://wa.me/2250714157323',
  phone: '07 14 15 73 23',
  phoneHref: 'tel:+2250714157323',
  email: 'stokeyatechnologies@gmail.com',
};

const contactActions: AssistantAction[] = [
  { label: 'WhatsApp support', href: `${SUPPORT.whatsapp}?text=${encodeURIComponent('Bonjour, j’ai besoin d’aide sur Stokeya.')}` },
  { label: 'Envoyer un email', href: `mailto:${SUPPORT.email}?subject=${encodeURIComponent('Aide Stokeya')}` },
];

export const KNOWLEDGE: KnowledgeEntry[] = [
  // ───────────── Produits ─────────────
  {
    id: 'add-product',
    topic: 'Produits',
    question: 'Comment ajouter un produit ?',
    keywords: ['ajouter produit', 'nouveau produit', 'creer produit', 'enregistrer produit', 'ajout produit', 'mettre produit', 'ajouter article', 'nouvel article', 'ajouter', 'produit', 'article'],
    answer:
      'Ajouter un produit prend moins d’une minute :\n' +
      '1. Ouvrez **Produits** puis touchez **Nouveau produit** (bouton + sur téléphone).\n' +
      '2. Ajoutez une photo (facultatif), le **nom**, le **prix de vente** et la **quantité en stock**.\n' +
      '3. Choisissez une catégorie ou tapez un nouveau nom : elle est créée automatiquement.\n' +
      '4. Cliquez **Enregistrer**.\n' +
      'Astuce : **Enregistrer et ajouter** vide le formulaire mais garde la catégorie, pour enchaîner plusieurs produits. Raccourci clavier : Ctrl + Entrée.',
    actions: [{ label: 'Ajouter un produit', path: '/products?new=1', screen: 'ProductCreate' }],
    related: ['import-products', 'variants', 'barcode', 'wholesale'],
  },
  {
    id: 'import-products',
    topic: 'Produits',
    question: 'Comment importer mes produits depuis Excel ?',
    keywords: ['importer', 'import', 'excel', 'csv', 'xlsx', 'fichier', 'plusieurs produits', 'beaucoup de produits', 'en masse', 'liste de produits'],
    answer:
      'Vous pouvez importer tout votre catalogue d’un coup :\n' +
      '1. Ouvrez **Produits → Importer**.\n' +
      '2. Déposez votre fichier **.xlsx** ou **.csv** (un modèle est téléchargeable sur la page).\n' +
      '3. Stokeya reconnaît les colonnes automatiquement (nom, prix, quantité, catégorie…). Si une colonne n’est pas trouvée, il vous demande laquelle utiliser.\n' +
      '4. Vérifiez l’aperçu puis validez.\n' +
      'Pas besoin de préparer le fichier : une simple liste avec nom et prix suffit.',
    actions: [{ label: 'Importer des produits', path: '/products/import', screen: 'ProductImport' }],
    related: ['add-product', 'product-limit'],
  },
  {
    id: 'edit-product',
    topic: 'Produits',
    question: 'Comment modifier ou supprimer un produit ?',
    keywords: ['modifier produit', 'changer prix', 'modifier prix', 'supprimer produit', 'effacer produit', 'editer', 'corriger produit', 'changer photo', 'modifier'],
    answer:
      'Dans **Produits**, cliquez sur le produit (ou l’icône crayon) : le même formulaire s’ouvre avec ses informations.\n' +
      'Modifiez ce que vous voulez (prix, photo, catégorie…) puis **Enregistrer**.\n' +
      'Pour le supprimer, utilisez le bouton **Supprimer** en bas à gauche du formulaire. Un produit déjà vendu reste visible dans l’historique des ventes.',
    actions: [{ label: 'Voir mes produits', path: '/products', screen: 'MainTabs' }],
    related: ['add-product', 'stock-adjust'],
  },
  {
    id: 'variants',
    topic: 'Produits',
    question: 'Comment gérer les tailles et couleurs (variantes) ?',
    keywords: ['variante', 'variantes', 'taille', 'tailles', 'couleur', 'couleurs', 'pointure', 'declinaison', 'modele'],
    answer:
      'Dans le formulaire produit, ouvrez la section **Variantes** :\n' +
      '1. Choisissez un modèle prêt à l’emploi (**Tailles**, **Couleurs**, **Pointures**, **Contenance**) ou **Autre**.\n' +
      '2. Tapez chaque valeur puis Entrée (ex. S, M, L).\n' +
      'Sur la boutique en ligne, le client choisira sa variante avant d’ajouter au panier.',
    actions: [{ label: 'Ajouter un produit', path: '/products?new=1', screen: 'ProductCreate' }],
    related: ['add-product', 'shop-setup'],
  },
  {
    id: 'wholesale',
    topic: 'Produits',
    question: 'Comment faire un prix de gros ?',
    keywords: ['prix de gros', 'gros', 'grossiste', 'remise quantite', 'prix degressif', 'reduction quantite', 'demi gros'],
    answer:
      'Dans le formulaire produit, ouvrez **Prix de gros** :\n' +
      '1. Indiquez la **quantité minimum** (ex. à partir de 10 pièces).\n' +
      '2. Choisissez un **prix fixe** ou une **remise** (en % ou en montant).\n' +
      'Le prix de gros s’applique automatiquement en caisse et sur la boutique en ligne dès que la quantité est atteinte.',
    actions: [{ label: 'Mes produits', path: '/products', screen: 'MainTabs' }],
    related: ['add-product', 'pos-sell'],
  },
  {
    id: 'barcode',
    topic: 'Produits',
    question: 'Comment utiliser les codes-barres et étiquettes ?',
    keywords: ['code barre', 'code-barre', 'codes barres', 'etiquette', 'etiquettes', 'imprimer etiquette', 'scanner', 'scan', 'ean', 'qr'],
    answer:
      '• **Produit sans code-barres** : dans le formulaire (section Plus de détails), le bouton **Générer** crée un code EAN-13 valide.\n' +
      '• **Imprimer des étiquettes** : ouvrez **Étiquettes**, choisissez les produits et le nombre d’étiquettes, puis imprimez.\n' +
      '• **Scanner** : en caisse, scannez avec une douchette USB ou la caméra. La page **Scan** permet aussi de retrouver un produit ou de faire une entrée de stock rapidement.',
    actions: [
      { label: 'Étiquettes', path: '/labels', screen: 'Labels' },
      { label: 'Scanner', path: '/scan', screen: 'Scan' },
    ],
    related: ['pos-sell', 'stock-entry'],
  },
  {
    id: 'categories',
    topic: 'Produits',
    question: 'Comment organiser mes catégories ?',
    keywords: ['categorie', 'categories', 'famille', 'rayon', 'classer', 'organiser', 'marque', 'marques', 'unite'],
    answer:
      'Les catégories se créent toutes seules : tapez un nouveau nom dans le champ Catégorie du produit.\n' +
      'Pour renommer, supprimer ou voir toutes vos catégories, ouvrez la page **Catégories**. Les marques et unités (pièce, kg, carton…) fonctionnent de la même façon.',
    actions: [{ label: 'Catégories', path: '/categories', screen: 'Categories' }],
    related: ['add-product'],
  },

  // ───────────── Ventes / caisse ─────────────
  {
    id: 'pos-sell',
    topic: 'Ventes',
    question: 'Comment faire une vente en caisse ?',
    keywords: ['vendre', 'vente', 'caisse', 'encaisser', 'pos', 'faire une vente', 'ticket', 'client paye', 'ouvrir caisse'],
    answer:
      '1. Ouvrez **Caisse**.\n' +
      '2. Ajoutez les produits : touchez-les, recherchez-les ou scannez leur code-barres.\n' +
      '3. Ajustez les quantités et une éventuelle remise.\n' +
      '4. Choisissez le paiement : **espèces**, **mobile money**, **carte** ou **crédit client**.\n' +
      '5. Validez : le stock est déduit automatiquement et vous pouvez imprimer ou partager le ticket.',
    actions: [{ label: 'Ouvrir la caisse', path: '/pos', screen: 'POS' }],
    related: ['sales-history', 'customer-credit', 'receipt'],
  },
  {
    id: 'sales-history',
    topic: 'Ventes',
    question: 'Où voir mes ventes et annuler une vente ?',
    keywords: ['historique ventes', 'mes ventes', 'liste ventes', 'annuler vente', 'retour', 'rembourser', 'remboursement', 'facture', 'ventes du jour', 'chiffre'],
    answer:
      'La page **Ventes** liste toutes vos ventes avec filtres par date, vendeur et mode de paiement.\n' +
      'Cliquez sur une vente pour voir le détail, réimprimer le ticket ou la facture, ou l’annuler (le stock est alors remis).',
    actions: [{ label: 'Mes ventes', path: '/sales' }],
    related: ['reports', 'pos-sell'],
  },
  {
    id: 'receipt',
    topic: 'Ventes',
    question: 'Comment personnaliser mon ticket ou ma facture ?',
    keywords: ['ticket', 'recu', 'facture', 'imprimer ticket', 'imprimante', 'logo ticket', 'bas de ticket', 'prefixe facture', 'personnaliser'],
    answer:
      'Ouvrez **Préférences → Documents** : vous pouvez définir le préfixe des factures et le message en bas de ticket.\n' +
      'Le nom, le logo et les coordonnées de l’entreprise se règlent aussi dans **Préférences**.',
    actions: [{ label: 'Préférences', path: '/preferences', screen: 'Profile' }],
    related: ['pos-sell'],
  },
  {
    id: 'customer-credit',
    topic: 'Clients',
    question: 'Comment vendre à crédit et suivre les dettes clients ?',
    keywords: ['credit', 'dette', 'dettes', 'creance', 'doit', 'payer plus tard', 'client doit', 'avance', 'acompte', 'clients'],
    answer:
      '1. Créez le client dans **Clients** (ou directement depuis la caisse).\n' +
      '2. En caisse, choisissez le paiement **Crédit** et sélectionnez le client.\n' +
      '3. Dans **Clients**, vous voyez le solde dû de chacun et vous enregistrez ses remboursements.\n' +
      'Le crédit client est inclus dans les packs Business et Enterprise.',
    actions: [{ label: 'Mes clients', path: '/customers', screen: 'Customers' }],
    related: ['pos-sell', 'plans'],
  },

  // ───────────── Stock ─────────────
  {
    id: 'stock-entry',
    topic: 'Stock',
    question: 'Comment ajouter du stock (réapprovisionner) ?',
    keywords: ['ajouter stock', 'entree stock', 'reapprovisionner', 'reappro', 'recu marchandise', 'arrivage', 'remplir stock', 'augmenter stock', 'stock'],
    answer:
      'Deux façons :\n' +
      '• **Rapide** : page **Stock**, cliquez sur le produit puis **Entrée**, indiquez la quantité reçue.\n' +
      '• **Avec fournisseur** : créez un **Achat** ; à la réception, le stock est augmenté et le coût d’achat mis à jour.\n' +
      'Vous pouvez aussi scanner les produits depuis la page **Scan** pour aller plus vite.',
    actions: [
      { label: 'Stock', path: '/stock', screen: 'MainTabs' },
      { label: 'Achats', path: '/purchases', screen: 'Purchases' },
    ],
    related: ['stock-adjust', 'purchases', 'low-stock'],
  },
  {
    id: 'stock-adjust',
    topic: 'Stock',
    question: 'Mon stock est faux, comment le corriger ?',
    keywords: ['stock faux', 'corriger stock', 'ajuster', 'ajustement', 'inventaire', 'perte', 'casse', 'vol', 'faire inventaire', 'inventorier', 'sortie stock', 'stock negatif', 'compter'],
    answer:
      '• **Corriger un produit** : page **Stock**, ouvrez le produit puis **Ajuster** et saisissez la quantité réelle comptée (indiquez le motif : casse, perte…).\n' +
      '• **Inventaire complet** : depuis **Stock**, lancez une **session d’inventaire**, comptez les produits puis validez : les écarts sont corrigés en une fois.\n' +
      'Chaque mouvement est enregistré dans l’**historique** du produit et la page **Traçabilité**.',
    actions: [
      { label: 'Stock', path: '/stock', screen: 'MainTabs' },
      { label: 'Traçabilité', path: '/traceability', screen: 'Traceability' },
    ],
    related: ['stock-entry', 'low-stock'],
  },
  {
    id: 'low-stock',
    topic: 'Stock',
    question: 'Comment être alerté quand un produit va manquer ?',
    keywords: ['alerte', 'alertes', 'stock faible', 'rupture', 'manque', 'seuil', 'notification', 'bientot fini', 'epuise'],
    answer:
      'Chaque produit a un **seuil d’alerte** (section Plus de détails du formulaire). Un seuil global peut être défini dans **Préférences**.\n' +
      'Quand le stock passe sous ce seuil, le produit apparaît en **Stock faible** (filtre de la page Produits) et un badge s’affiche sur le menu **Stock**.',
    actions: [{ label: 'Voir le stock', path: '/stock', screen: 'MainTabs' }],
    related: ['stock-entry'],
  },
  {
    id: 'transfers',
    topic: 'Stock',
    question: 'Comment transférer du stock entre boutiques ou entrepôts ?',
    keywords: ['transfert', 'transferer', 'deplacer stock', 'envoyer stock', 'entre boutique', 'vers autre boutique', 'autre boutique stock', 'demande de stock', 'demande', 'requete'],
    answer:
      '• **Transfert** : page **Transferts**, choisissez le site de départ, le site d’arrivée et les produits. Le stock est déplacé à la validation de la réception.\n' +
      '• **Demande de stock** : un point de vente peut demander des produits depuis **Demandes** ; le responsable l’accepte et le transfert est créé.\n' +
      'Disponible avec plusieurs sites (packs Business et Enterprise).',
    actions: [
      { label: 'Transferts', path: '/transfers' },
      { label: 'Demandes', path: '/requests', screen: 'StockRequests' },
    ],
    related: ['sites'],
  },
  {
    id: 'sites',
    topic: 'Stock',
    question: 'Comment ajouter un point de vente ou un entrepôt ?',
    keywords: ['ajouter point de vente', 'nouveau point de vente', 'creer point de vente', 'site', 'sites', 'point de vente', 'succursale', 'autre boutique', 'deuxieme boutique', 'entrepot', 'depot', 'magasin', 'agence'],
    answer:
      'Ouvrez **Sites & boutique** :\n' +
      '• **Boutique principale** : votre site par défaut (caisse + stock).\n' +
      '• **Points de vente** : ajoutez une autre boutique avec sa propre caisse et son propre stock.\n' +
      '• **Entrepôts** : lieux de stockage sans caisse.\n' +
      'Le pack Starter comprend un seul site ; Business : jusqu’à 5 points de vente et 3 entrepôts ; Enterprise : illimité.',
    actions: [{ label: 'Sites & boutique', path: '/sites', screen: 'Sites' }],
    related: ['transfers', 'plans', 'users'],
  },

  // ───────────── Boutique en ligne ─────────────
  {
    id: 'shop-setup',
    topic: 'Boutique en ligne',
    question: 'Comment créer et partager ma boutique en ligne ?',
    keywords: ['boutique en ligne', 'site web', 'vendre en ligne', 'lien boutique', 'partager boutique', 'catalogue en ligne', 'e-commerce', 'ecommerce', 'shop', 'boutique', 'whatsapp boutique'],
    answer:
      '1. Ouvrez **Sites & boutique → Boutique en ligne**.\n' +
      '2. Renseignez le nom, le logo, la bannière, le numéro WhatsApp et les moyens de paiement (Wave, Orange Money, à la livraison).\n' +
      '3. Copiez le **lien de la boutique** ou partagez-le directement sur WhatsApp.\n' +
      'Vos produits en stock y apparaissent automatiquement avec leurs photos. La boutique en ligne est incluse dès le pack Business.',
    actions: [{ label: 'Configurer ma boutique', path: '/sites', screen: 'Sites' }],
    related: ['shop-orders', 'shop-hide-product', 'plans'],
  },
  {
    id: 'shop-orders',
    topic: 'Boutique en ligne',
    question: 'Comment traiter les commandes de la boutique en ligne ?',
    keywords: ['commande', 'commandes', 'commande en ligne', 'livraison', 'livrer', 'client a commande', 'nouvelle commande', 'preparer commande', 'retrait'],
    answer:
      'Les nouvelles commandes arrivent dans **Commandes** (un badge indique celles en attente).\n' +
      '1. Ouvrez la commande : coordonnées du client, produits, livraison ou retrait, paiement.\n' +
      '2. Contactez le client en un clic (appel ou WhatsApp).\n' +
      '3. Faites avancer le statut : confirmée → en préparation → livrée.\n' +
      'Le stock est déduit de la boutique principale. Le client peut suivre sa commande avec son numéro.',
    actions: [{ label: 'Mes commandes', path: '/orders', screen: 'ShopOrders' }],
    related: ['shop-setup'],
  },
  {
    id: 'shop-hide-product',
    topic: 'Boutique en ligne',
    question: 'Comment masquer un produit ou le stock sur la boutique ?',
    keywords: ['masquer', 'cacher', 'pas en ligne', 'retirer de la boutique', 'afficher stock', 'visible', 'invisible'],
    answer:
      'Dans **Sites & boutique → Boutique en ligne**, vous choisissez d’afficher ou non les quantités en stock.\n' +
      'Un produit en rupture apparaît comme **Épuisé** en fin de catalogue. Pour retirer un produit du catalogue, mettez son stock à 0 (il s’affiche « Épuisé ») ou supprimez-le.',
    actions: [{ label: 'Boutique en ligne', path: '/sites', screen: 'Sites' }],
    related: ['shop-setup'],
  },

  // ───────────── Achats / finances ─────────────
  {
    id: 'purchases',
    topic: 'Finances',
    question: 'Comment enregistrer un achat fournisseur ?',
    keywords: ['achat', 'achats', 'fournisseur', 'fournisseurs', 'commande fournisseur', 'bon de commande', 'acheter marchandise'],
    answer:
      '1. Créez le fournisseur dans **Fournisseurs** (une seule fois).\n' +
      '2. Ouvrez **Achats → Nouvel achat**, choisissez le fournisseur, ajoutez les produits, quantités et prix d’achat.\n' +
      '3. À la réception de la marchandise, validez : le stock et le coût d’achat sont mis à jour automatiquement.',
    actions: [
      { label: 'Achats', path: '/purchases', screen: 'Purchases' },
      { label: 'Fournisseurs', path: '/suppliers', screen: 'Suppliers' },
    ],
    related: ['stock-entry', 'expenses'],
  },
  {
    id: 'expenses',
    topic: 'Finances',
    question: 'Comment noter mes dépenses ?',
    keywords: ['depense', 'depenses', 'charge', 'charges', 'loyer', 'salaire', 'electricite', 'frais', 'transport'],
    answer:
      'Ouvrez **Dépenses → Nouvelle dépense** : montant, catégorie (loyer, transport, salaires…), date et note.\n' +
      'Les dépenses sont prises en compte dans le **bénéfice** des rapports.',
    actions: [{ label: 'Dépenses', path: '/expenses', screen: 'Expenses' }],
    related: ['reports'],
  },
  {
    id: 'reports',
    topic: 'Finances',
    question: 'Comment voir mon bénéfice et mes statistiques ?',
    keywords: ['benefice', 'marge', 'profit', 'gain', 'statistique', 'statistiques', 'rapport', 'rapports', 'bilan', 'combien j ai gagne', 'meilleures ventes', 'tableau de bord', 'chiffre d affaires'],
    answer:
      '• Le **Tableau de bord** résume la journée : ventes, nombre de tickets, alertes de stock.\n' +
      '• La page **Rapports** donne le chiffre d’affaires, le bénéfice (ventes − coût d’achat − dépenses), les meilleurs produits et vendeurs, par période, avec export Excel.\n' +
      'Pour un bénéfice juste, renseignez le **prix d’achat** de vos produits.',
    actions: [
      { label: 'Rapports', path: '/reports', screen: 'Reports' },
      { label: 'Tableau de bord', path: '/', screen: 'MainTabs' },
    ],
    related: ['expenses', 'sales-history'],
  },

  // ───────────── Équipe / compte ─────────────
  {
    id: 'users',
    topic: 'Équipe',
    question: 'Comment ajouter un employé (caissier, gérant) ?',
    keywords: ['employe', 'employes', 'utilisateur', 'utilisateurs', 'caissier', 'caissiere', 'gerant', 'vendeur', 'equipe', 'ajouter personne', 'acces', 'droits', 'permission', 'role', 'magasinier'],
    answer:
      '1. Ouvrez **Utilisateurs → Nouvel utilisateur** (réservé à l’administrateur).\n' +
      '2. Saisissez son nom, son email (qui lui sert d’identifiant) et un mot de passe d’au moins 8 caractères.\n' +
      '3. Choisissez son **rôle** (caissier, gérant, magasinier…) et son **site** : il ne verra que ce dont il a besoin.\n' +
      'Nombre d’utilisateurs : 1 (Starter), 5 (Business), illimité (Enterprise).',
    actions: [{ label: 'Utilisateurs', path: '/users', screen: 'Users' }],
    related: ['plans', 'sites'],
  },
  {
    id: 'plans',
    topic: 'Abonnement',
    question: 'Quels sont les packs et leurs prix ?',
    keywords: ['prix', 'tarif', 'tarifs', 'pack', 'packs', 'offre', 'abonnement', 'combien coute', 'starter', 'business', 'enterprise', 'entreprise', 'essai', 'gratuit', 'formule'],
    answer:
      '• **Essai gratuit** : pour découvrir (50 produits).\n' +
      '• **Starter — 3 000 F/mois** (30 000 F/an) : 1 utilisateur, 1 boutique, 1 000 produits.\n' +
      '• **Business — 5 000 F/mois** (50 000 F/an) : 5 utilisateurs, 5 points de vente, 3 entrepôts, 10 000 produits, boutique en ligne, crédit client.\n' +
      '• **Enterprise — 10 000 F/mois** (100 000 F/an) : tout illimité et toutes les fonctionnalités.\n' +
      'L’abonnement annuel revient à 2 mois offerts.',
    actions: [{ label: 'Voir les packs', path: '/subscription', screen: 'Subscription' }],
    related: ['renew', 'product-limit'],
  },
  {
    id: 'renew',
    topic: 'Abonnement',
    question: 'Comment payer ou renouveler mon abonnement ?',
    keywords: ['payer', 'paiement', 'renouveler', 'renouvellement', 'expire', 'expiration', 'abonnement expire', 'bloque', 'mobile money', 'wave', 'orange money', 'carte bancaire', 'changer de pack', 'upgrade'],
    answer:
      '1. Ouvrez **Abonnement**.\n' +
      '2. Choisissez le pack et la durée (mois ou année).\n' +
      '3. Payez par mobile money ou carte : l’abonnement est activé dès la confirmation du paiement.\n' +
      'Si votre abonnement a expiré, vos données sont conservées : renouvelez pour retrouver l’accès complet. En cas de souci de paiement, contactez le support avec la référence de la transaction.',
    actions: [{ label: 'Mon abonnement', path: '/subscription', screen: 'Subscription' }, ...contactActions.slice(0, 1)],
    related: ['plans'],
  },
  {
    id: 'product-limit',
    topic: 'Abonnement',
    question: 'Je ne peux plus ajouter de produits, pourquoi ?',
    keywords: ['ne peux plus ajouter', 'peux plus ajouter', 'limite', 'plafond', 'maximum', 'ne peux plus', 'impossible ajouter', 'bloque ajout', 'trop de produits', 'quota'],
    answer:
      'Chaque pack a un nombre maximum de produits : 50 (essai), 1 000 (Starter), 10 000 (Business), illimité (Enterprise).\n' +
      'Si vous atteignez la limite ou si l’abonnement a expiré, l’ajout est bloqué. Passez à un pack supérieur ou renouvelez depuis **Abonnement**.',
    actions: [{ label: 'Mon abonnement', path: '/subscription', screen: 'Subscription' }],
    related: ['plans', 'renew'],
  },
  {
    id: 'password',
    topic: 'Compte',
    question: 'J’ai oublié mon mot de passe',
    keywords: ['mot de passe', 'oublie', 'connexion', 'connecter', 'login', 'identifiant', 'reinitialiser', 'changer mot de passe', 'compte bloque', 'acceder'],
    answer:
      '• **Mot de passe oublié** : sur l’écran de connexion, cliquez **Mot de passe oublié** et suivez le lien reçu par email.\n' +
      '• **Changer son mot de passe** : ouvrez **Mon profil**.\n' +
      '• **Un employé a oublié le sien** : l’administrateur ouvre sa fiche dans **Utilisateurs** et lui saisit un nouveau mot de passe.',
    actions: [{ label: 'Mon profil', path: '/profile', screen: 'Profile' }],
    related: ['users'],
  },
  {
    id: 'settings',
    topic: 'Compte',
    question: 'Comment changer la devise, la langue ou les couleurs ?',
    keywords: ['devise', 'monnaie', 'langue', 'anglais', 'couleur', 'theme', 'mode sombre', 'parametre', 'parametres', 'reglage', 'reglages', 'preferences', 'logo', 'nom entreprise', 'sauvegarde'],
    answer:
      'Ouvrez **Préférences** : informations de l’entreprise, devise, langue, couleur principale et thème, seuil d’alerte de stock, documents (factures, tickets), sécurité (déconnexion automatique) et sauvegardes.',
    actions: [{ label: 'Préférences', path: '/preferences', screen: 'Profile' }],
    related: ['receipt'],
  },
  {
    id: 'mobile-app',
    topic: 'Compte',
    question: 'Y a-t-il une application mobile ?',
    keywords: ['application', 'mobile', 'telephone', 'android', 'iphone', 'appli', 'smartphone', 'hors ligne', 'internet'],
    answer:
      'Oui, Stokeya existe en application mobile avec le même compte : caisse, produits (photo directe depuis l’appareil), stock, scan des codes-barres avec la caméra et commandes.\n' +
      'Vos données sont synchronisées entre le téléphone et l’ordinateur. Une connexion internet est nécessaire.',
    related: ['barcode', 'add-product'],
  },
  {
    id: 'contact',
    topic: 'Support',
    question: 'Parler à une personne du support',
    keywords: ['humain', 'conseiller', 'support', 'parler', 'appeler', 'contact', 'contacter', 'aide', 'assistance', 'probleme', 'bug', 'erreur', 'ne marche pas', 'marche pas', 'fonctionne pas', 'plainte'],
    answer:
      `L’équipe Stokeya vous répond directement :\n` +
      `• WhatsApp / téléphone : **${SUPPORT.phone}**\n` +
      `• Email : **${SUPPORT.email}**\n` +
      'Pour aller plus vite, décrivez le problème, la page concernée et, si possible, une capture d’écran.',
    actions: contactActions,
  },
];

// ───────────────────────── Moteur ─────────────────────────

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const STOP = new Set(
  'je j tu il on nous vous ils le la les l un une des du de d a au aux et ou en dans sur pour par avec mon ma mes ton ta tes son sa ses que qui quoi comment est ce c cette ces se s ne pas plus y faire fait veux voudrais peux peut puis dois doit svp stp merci bonjour salut moi me m comme quand ou pourquoi quel quelle quels quelles il elle'.split(' '),
);

const tokens = (s: string) => normalize(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w));

/** Tolère les petites fautes et le pluriel : "produis" ≈ "produit", "ventes" ≈ "vente". */
const near = (a: string, b: string) => {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  let i = 0;
  let j = 0;
  let diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
};

export function scoreEntry(entry: KnowledgeEntry, query: string): number {
  const q = ` ${normalize(query)} `;
  const qTokens = tokens(query);
  let score = 0;
  for (const kw of entry.keywords) {
    if (kw.includes(' ')) {
      if (q.includes(` ${kw} `)) score += 4 + kw.split(' ').length;
      else {
        const parts = kw.split(' ').filter((w) => !STOP.has(w));
        const hits = parts.filter((p) => qTokens.some((t) => near(t, p))).length;
        if (parts.length > 1 && hits === parts.length) score += 3 + parts.length;
      }
    } else if (qTokens.some((t) => near(t, kw))) {
      score += 2;
    }
  }
  const qWords = new Set(tokens(entry.question));
  for (const t of qTokens) if ([...qWords].some((w) => near(t, w))) score += 1;
  return score;
}

export type AssistantReply =
  | { kind: 'answer'; entry: KnowledgeEntry; alternatives: KnowledgeEntry[] }
  | { kind: 'smalltalk'; text: string; suggestions: KnowledgeEntry[] }
  | { kind: 'unknown'; suggestions: KnowledgeEntry[] };

export const byId = (id: string) => KNOWLEDGE.find((e) => e.id === id);

const SMALLTALK: Array<{ re: RegExp; text: string }> = [
  { re: /^(bonjour|bonsoir|salut|hello|hi|coucou|yo|bjr|slt|cc)\b/, text: 'Bonjour ! Je suis l’assistant Stokeya. Posez-moi votre question ou choisissez un sujet ci-dessous.' },
  { re: /^(merci|thanks|super|parfait|top|ok merci|cool|genial)\b/, text: 'Avec plaisir ! N’hésitez pas si vous avez une autre question.' },
  { re: /^(qui es tu|tu es qui|t es qui|c est quoi stokeya|stokeya c est quoi|que fais tu)/, text: 'Je suis l’assistant automatique de Stokeya. Je connais toutes les fonctions de l’application (produits, caisse, stock, boutique en ligne, abonnement…) et je vous guide pas à pas. Pour un cas particulier, je vous mets en relation avec l’équipe.' },
];

export const DEFAULT_SUGGESTIONS = ['add-product', 'pos-sell', 'stock-entry', 'shop-setup', 'renew', 'contact'];

export function answer(query: string, contextPath = ''): AssistantReply {
  const n = normalize(query);
  for (const s of SMALLTALK) {
    if (s.re.test(n) && tokens(query).length <= 3) {
      return { kind: 'smalltalk', text: s.text, suggestions: suggestionsFor(contextPath) };
    }
  }
  const ranked = KNOWLEDGE.map((entry) => ({ entry, score: scoreEntry(entry, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best || best.score < 2) {
    return { kind: 'unknown', suggestions: ranked.slice(0, 3).map((r) => r.entry).concat(byId('contact')!).filter((e, i, arr) => arr.indexOf(e) === i) };
  }
  const alternatives = ranked
    .slice(1)
    .filter((r) => r.score >= Math.max(3, best.score * 0.6))
    .slice(0, 2)
    .map((r) => r.entry);
  return { kind: 'answer', entry: best.entry, alternatives };
}

/** Suggestions adaptées à la page où se trouve l'utilisateur. */
export function suggestionsFor(contextPath: string): KnowledgeEntry[] {
  const map: Array<[RegExp, string[]]> = [
    [/^\/products\/import|ProductImport/, ['import-products', 'add-product', 'product-limit']],
    [/^\/products|Product/, ['add-product', 'import-products', 'variants', 'barcode']],
    [/^\/categories|Categories/, ['categories', 'add-product']],
    [/^\/labels|^\/scan|Labels|Scan/, ['barcode', 'stock-entry']],
    [/^\/pos|POS/, ['pos-sell', 'customer-credit', 'receipt', 'wholesale']],
    [/^\/sales/, ['sales-history', 'reports', 'receipt']],
    [/^\/stock|^\/traceability|Stock|Traceability/, ['stock-entry', 'stock-adjust', 'low-stock']],
    [/^\/transfers|^\/requests|StockRequests/, ['transfers', 'sites']],
    [/^\/sites|Sites/, ['sites', 'shop-setup', 'transfers']],
    [/^\/orders|ShopOrders/, ['shop-orders', 'shop-setup']],
    [/^\/customers|Customers/, ['customer-credit']],
    [/^\/suppliers|^\/purchases|Suppliers|Purchases/, ['purchases', 'stock-entry']],
    [/^\/expenses|Expenses/, ['expenses', 'reports']],
    [/^\/reports|Reports/, ['reports', 'expenses']],
    [/^\/users|Users/, ['users', 'password']],
    [/^\/subscription|^\/payment|Subscription/, ['plans', 'renew', 'product-limit']],
    [/^\/preferences|^\/profile|Profile/, ['settings', 'password', 'receipt']],
  ];
  const hit = map.find(([re]) => re.test(contextPath));
  const ids = [...(hit ? hit[1] : []), ...DEFAULT_SUGGESTIONS];
  return [...new Set(ids)].slice(0, 5).map((id) => byId(id)!).filter(Boolean);
}
