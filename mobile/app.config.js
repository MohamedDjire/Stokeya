/**
 * Complète app.json au moment du build.
 *
 * Notifications Android : le fichier Firebase `google-services.json` (projet Firebase de Stokeya,
 * application Android `com.stokeya.app`) est obligatoire pour recevoir les notifications quand
 * l'app est fermée. Il est ajouté automatiquement dès qu'il est présent dans ce dossier.
 */
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const googleServices = path.join(__dirname, 'google-services.json');
  if (fs.existsSync(googleServices)) {
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  }
  return config;
};
