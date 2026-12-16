/**
 * Complète app.json au moment du build.
 *
 * Notifications Android : le fichier Firebase `google-services.json` (projet Firebase de Stokeya,
 * application Android `com.stokeya.app`) est obligatoire pour recevoir les notifications quand
 * l'app est fermée.
 *
 * Ce fichier contient une clé d'API Google : il n'est plus suivi par git (voir .gitignore).
 * - En local : placez-le dans ce dossier, il est détecté automatiquement.
 * - Sur EAS : créez une variable d'environnement de type « fichier » nommée GOOGLE_SERVICES_JSON
 *   (eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret).
 */
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const localFile = path.join(__dirname, 'google-services.json');
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(localFile) ? './google-services.json' : undefined);

  if (googleServicesFile) {
    config.android = { ...config.android, googleServicesFile };
  }
  return config;
};
