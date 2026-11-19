# Lancement de l’application Stokeya (Android, iOS, Windows)

Une seule base de code (Expo SDK 58 / React Native) produit trois applications :

| Plateforme | Format | Distribution |
|---|---|---|
| Android | `.aab` (Play Store) / `.apk` (test) | Google Play Console |
| iOS / iPadOS | `.ipa` | App Store Connect |
| Windows (et Mac, Linux, Chromebook) | Application web installable (PWA) | Hébergée sur un sous-domaine, installable depuis Edge / Chrome |

> **Windows :** Expo ne propose pas de cible native Windows (`react-native-windows` n’est pas compatible avec Expo).
> La version Windows est donc la même application compilée pour le web, installable comme un vrai logiciel :
> icône dans le menu Démarrer et la barre des tâches, fenêtre dédiée, démarrage hors ligne de l’interface.
> Elle peut aussi être publiée sur le Microsoft Store via [PWABuilder](https://www.pwabuilder.com/) (paquet MSIX).

---

## 1. Vérifications avant chaque version

```bash
cd mobile
npm run typecheck     # TypeScript : 0 erreur attendue
npm run doctor        # Expo Doctor : 20/20 attendu
```

Tester sur un vrai téléphone : `npx expo start`, puis scanner le QR code (Expo Go).

## 2. Préparer le compte EAS (une seule fois)

```bash
npm install -g eas-cli
eas login
eas init            # remplace "to-set-after-eas-init" dans app.json par le vrai projectId
```

## 3. Android

```bash
npm run build:apk       # APK de test, à installer directement sur les téléphones
npm run build:android   # AAB de production pour le Play Store
eas submit -p android   # envoie sur la piste « internal » de la Play Console
```

Play Console, à remplir :
- Fiche : nom « Stokeya », description, captures (téléphone + tablette 7"/10").
- Sécurité des données : e-mail, nom, téléphone (compte) ; photos (produits) ; aucune donnée vendue.
- Autorisations : caméra uniquement (codes-barres, photos produits). Le micro et le stockage externe sont bloqués.
- Politique de confidentialité : URL obligatoire (ex. https://stokeya.com/confidentialite).

## 4. iOS

Il faut un compte Apple Developer (99 $/an). EAS crée les certificats automatiquement.

```bash
npm run build:ios
eas submit -p ios
```

App Store Connect, à remplir :
- Textes des autorisations : déjà en français dans `app.json` (caméra, photos).
- Chiffrement : `usesNonExemptEncryption: false` (HTTPS standard uniquement).
- Captures iPhone 6,7" + 6,5" et iPad 13".
- Compte de démonstration pour la revue Apple (e-mail + mot de passe d’un compte test avec des produits).

## 5. Windows (application web installable)

```bash
npm run build:web       # génère le dossier dist/
```

Déployer `dist/` sur un hébergement statique en **HTTPS**, par exemple `https://app.stokeya.com` :
- Toutes les routes doivent renvoyer `index.html` (application monopage).
- Ne pas mettre en cache `sw.js` ni `index.html` (en-tête `Cache-Control: no-cache`).
- Le backend doit autoriser cette origine dans `CORS_ALLOWED_ORIGINS` (Django).
- Variables à fournir au moment du build : `EXPO_PUBLIC_API_URL=https://api.stokeya.com/api/v1` et `EXPO_PUBLIC_WEB_URL=https://stokeya.com`.

Installation chez le client : ouvrir l’adresse dans Edge ou Chrome, puis cliquer sur « Installer Stokeya »
(icône à droite de la barre d’adresse). Douchettes USB et imprimantes de tickets fonctionnent comme sur un PC classique.

Microsoft Store (facultatif) : coller l’URL sur pwabuilder.com, puis télécharger le paquet Windows (MSIX) et le publier dans le Partner Center.

## 6. Abonnement et règles de paiement des stores

L’abonnement Stokeya se souscrit et se paie **uniquement sur le site** (pas de commission Apple / Google).
- Apps Android / iOS : écran **Mon pack** en lecture seule (pack, validité, limites). Aucun prix, aucun bouton « payer / renouveler », aucun lien vers une page de paiement, et les messages du serveur qui incitent à changer de pack sont filtrés (`src/config/billing.ts`).
- Web / Windows : achat du pack possible comme sur le site.
- Les encaissements du commerçant (caisse, Wave / Orange Money de ses clients, boutique en ligne) sont des ventes de biens physiques : ils ne sont pas soumis à la commission des stores et restent dans l’app.
- Fiches des stores : ne pas mentionner les prix des packs ni « abonnez-vous sur notre site » dans la description ou les captures.
- Revue Apple / Google : fournir un compte de démonstration **avec un abonnement actif**.

## 7. Notifications de commandes

- **App ouverte** (toutes plateformes, y compris Expo Go et Windows) : l’app interroge le serveur toutes les 20 s ; une nouvelle commande affiche un bandeau animé en haut de l’écran, une carte en tête de l’accueil et une pastille sur l’onglet « Plus ».
- **App fermée** (Android / iOS installés via EAS) : notification push envoyée par le serveur (service Expo Push) ; la toucher ouvre directement la commande.
  - Nécessite `eas init` (vrai `projectId` dans `app.json`), sinon seules les alertes in-app fonctionnent.
  - iOS : activer les notifications push au premier `eas build` (EAS crée la clé APNs).
  - Android : EAS configure FCM ; suivre l’assistant `eas credentials` si demandé.
  - Expo Go Android ne reçoit pas les push (limitation Expo depuis le SDK 53) : tester avec `npm run build:apk`.
- Serveur : `python manage.py migrate` (table `PushDevice`), le serveur doit pouvoir joindre `https://exp.host`.

## 8. Numéros de version

- `app.json` → `expo.version` : version visible (1.0.0, 1.1.0…).
- `android.versionCode` / `ios.buildNumber` : incrémentés automatiquement par EAS (`autoIncrement`).

## 9. Ce qui a été fait pour cette version

- **Design system** (`src/components/ui/`) : en-tête unifié, boutons, cartes, listes, puces, feuilles modales, sélecteurs, états vides et de chargement. Écrans contenus à 920 px de large sur tablette et PC.
- **Accessibilité** : zones tactiles d’au moins 48 px ; libellés VoiceOver / TalkBack sur toutes les icônes ; textes agrandissables (bornés pour ne pas casser la mise en page) ; contrastes AA ; focus clavier visible sur Windows.
- **Parité avec le web** :
  - prix de gros jusqu’à 5 paliers ;
  - 10 photos par produit ;
  - variantes (tailles, couleurs…) ;
  - réglages complets de la boutique en ligne (logo, couverture avec flou et assombrissement, couleurs, paiements Wave / Orange Money, réseaux sociaux, conditions).
- **Caisse** :
  - grille de produits ;
  - panier en bas sur téléphone, à côté du catalogue sur tablette et PC ;
  - prix de gros automatique, avec une incitation du type « +3 pour payer moins » ;
  - calcul de la monnaie à rendre ;
  - scan en continu ;
  - mode hors ligne.
- **Multiplateforme** :
  - remplacement de `Alert`, qui ne fonctionne pas sur web/Windows ;
  - envoi de photos et de fichiers compatible web ;
  - export Excel sur web ;
  - jetons de connexion uniquement dans le trousseau chiffré sur téléphone.
