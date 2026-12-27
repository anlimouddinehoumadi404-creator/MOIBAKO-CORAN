# Guide de génération d’un véritable APK Android signé — MOIBAKO CORAN

> **Transparence importante** : Cet environnement cloud est un conteneur **Web/Node.js**. Il ne contient ni le SDK Android, ni Gradle, ni de clé privée de signature (`.jks` / `.keystore`). Aucun binaire `.apk` factice n’est généré ni hébergé par l’application. Ce guide et le fichier `capacitor.config.json` préparent le projet réel à compiler et signer **sur votre machine locale ou dans un pipeline CI/CD** (GitHub Actions, Codemagic, etc.).

## 1. Prérequis sur la machine de build

- **Node.js** 20+ et **npm**
- **JDK 17** (`java -version`, `keytool -help`)
- **Android Studio** (avec Android SDK Platform 34+, Build-Tools, et variable `ANDROID_HOME`)

## 2. Préparer le projet Android natif (Capacitor)

Depuis la racine du dépôt MOIBAKO CORAN :

```bash
npm install
npm run build
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli
npx cap add android
npx cap sync android
```

La configuration `capacitor.config.json` déjà présente utilise :
- `appId`: `com.moibako.coran`
- `appName`: `MOIBAKO CORAN`
- `webDir`: `dist`
- `androidScheme`: `https` (indispensable pour Firebase Auth, CORS, Service Worker et sécurité HTTPS)

## 3. Générer et sauvegarder la clé de signature (une seule fois)

```bash
keytool -genkeypair -v \
  -keystore moibako-release.jks \
  -alias moibako_key \
  -keyalg RSA -keysize 2048 \
  -validity 10000
```

**Conservez `moibako-release.jks` et ses mots de passe hors de Git** (coffre-fort de mots de passe ou secrets CI/CD). Sans cette clé, vous ne pourrez plus publier de mise à jour compatible sur un APK direct déjà installé.

## 4. Configurer la signature Gradle Release

Dans `android/app/build.gradle`, ajoutez un bloc `signingConfigs.release` alimenté par variables d’environnement (jamais en dur dans le code) :

```gradle
signingConfigs {
    release {
        if (System.getenv("MOIBAKO_KEYSTORE_PATH") != null) {
            storeFile file(System.getenv("MOIBAKO_KEYSTORE_PATH"))
            storePassword System.getenv("MOIBAKO_KEYSTORE_PASSWORD")
            keyAlias System.getenv("MOIBAKO_KEY_ALIAS")
            keyPassword System.getenv("MOIBAKO_KEY_PASSWORD")
        }
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release
        minifyEnabled false
    }
}
```

## 5. Compiler l’APK signé (distribution directe) et l’AAB (Google Play)

```bash
export MOIBAKO_KEYSTORE_PATH="/chemin/vers/moibako-release.jks"
export MOIBAKO_KEYSTORE_PASSWORD="..."
export MOIBAKO_KEY_ALIAS="moibako_key"
export MOIBAKO_KEY_PASSWORD="..."

# APK signé pour le téléchargement direct depuis votre site officiel
./android/gradlew -p android assembleRelease

# AAB signé pour Google Play Store (Play App Signing)
./android/gradlew -p android bundleRelease
```

Fichiers produits :
- APK : `android/app/build/outputs/apk/release/app-release.apk`
- AAB : `android/app/build/outputs/bundle/release/app-release.aab`

## 6. Vérifier la signature et calculer l’empreinte SHA-256

```bash
# Vérification cryptographique de la signature APK
apksigner verify --verbose --print-certs android/app/build/outputs/apk/release/app-release.apk

# Empreinte SHA-256 exacte à coller dans l’interface Admin de MOIBAKO CORAN
sha256sum android/app/build/outputs/apk/release/app-release.apk
```

Conservez les **64 caractères hexadécimaux** produits par `sha256sum`.

## 7. Permissions et pont natif Android (`window.MoibakoNativeBridge`)

Pour activer l’installation directe guidée et les mises à jour intégrées Google Play (`Play In-App Updates`), déclarez dans `android/app/src/main/AndroidManifest.xml` :
- `android.permission.INTERNET`
- `android.permission.POST_NOTIFICATIONS` (Android 13+, pour les rappels de prière natifs en arrière-plan)
- `android.permission.REQUEST_INSTALL_PACKAGES` (**uniquement** dans la variante APK directe si vous implémentez l’installeur interne — ne pas inclure dans le bundle Google Play)

Le code Web de MOIBAKO CORAN (`src/lib/distributionChannel.ts`) détecte automatiquement un objet JavaScript `window.MoibakoNativeBridge` respectant ce contrat exact :

```kotlin
// Contrat attendu par src/types.ts (MoibakoNativeBridge)
interface MoibakoNativeBridge {
    // Retourne "google_play", "direct_apk" ou "unknown"
    @JavascriptInterface fun getInstallChannel(): String
    // Retourne le BuildConfig.VERSION_NAME installé (ex: "1.0.0")
    @JavascriptInterface fun getInstalledAppVersion(): String
    // Retourne Build.VERSION.SDK_INT (ex: 34)
    @JavascriptInterface fun getAndroidApiLevel(): Int
    // Méthodes asynchrones (via Promise JS ou pont Capacitor plugin) :
    // - checkPlayInAppUpdate(): { available, immediateAllowed, flexibleAllowed, availableVersionCode? }
    // - startPlayInAppUpdate(mode: "immediate" | "flexible"): { started, confirmedInstalled, message? }
    // - downloadAndInstallApk({ url, version, sha256? }): { started, confirmedInstalled, message? }
}
```

Règle de sécurité déjà appliquée côté Web : **aucune mise à jour n’est jamais déclarée « installée » tant que `getInstalledAppVersion()` n’est pas réellement ≥ à la version cible**.

## 8. Publier la version dans les deux canaux

1. **APK direct** :
   - Hébergez `app-release.apk` sur un serveur **HTTPS** fiable (ex. Firebase Hosting, Cloud Storage public en lecture seule, ou GitHub Releases).
   - Vérifiez que l’URL télécharge bien un vrai `application/vnd.android.package-archive`.
2. **Google Play Store** :
   - Téléversez `app-release.aab` dans **Google Play Console** → Test interne → Production.
   - Récupérez l’URL publique Play Store (`https://play.google.com/store/apps/details?id=com.moibako.coran`).
3. **Déclarer la publication dans MOIBAKO CORAN** :
   - Connectez-vous avec le compte administrateur (`Administration` → `Mises à jour`).
   - Créez une nouvelle release (`status: published`, `distributionMode: hybrid` ou `android_apk` / `android_play`).
   - Renseignez la version (`1.1.0`, etc.), les notes de version, l’URL HTTPS de l’APK, l’URL Play Store et l’empreinte **SHA-256 (64 caractères hex)**.
   - Les utilisateurs recevront automatiquement la notification de mise à jour adaptée à leur canal d’installation avec demande explicite de confirmation.

## 9. Rappels de prière en arrière-plan (Android natif)

Dans un navigateur Web/PWA fermé, les minuteurs JavaScript s’arrêtent : la section **Prières** du site affiche donc des notifications locales honnêtes tant que l’onglet ou la PWA est ouvert(e). Dans l’application Android Capacitor, vous pouvez ajouter `@capacitor/local-notifications` + un `AlarmManager` exact pour planifier les 5 rappels quotidiens même lorsque l’application est fermée.
