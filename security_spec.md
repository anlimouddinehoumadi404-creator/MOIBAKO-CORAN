# Spécification de Sécurité Firestore — MOIBAKO CORAN

## 1. Invariants de données
- Aucune lecture ou écriture n'est autorisée par défaut (`match /{document=**} { allow read, write: if false; }`).
- Les contenus éditoriaux publics (`courses`, `stories`, `invocations`, `quiz_questions`) sont lisibles publiquement uniquement lorsque `status == 'published'`, et administrables uniquement par un administrateur vérifié (`request.auth.token.email_verified == true`).
- L'utilisateur non-administrateur ne peut jamais lire les brouillons (`status == 'draft'`), ni créer/modifier/supprimer du contenu éditorial, ni s'auto-attribuer le rôle administrateur dans `/admins`.
- Les préférences (`/users/{userId}`), favoris (`/users/{userId}/favorites/{favId}`) et résultats de quiz (`/users/{userId}/quiz_results/{resultId}`) sont strictement privés et accessibles uniquement à leur propriétaire (`request.auth.uid == userId`) ou à un administrateur vérifié.
- Tous les champs `createdAt` et `updatedAt` doivent valoir `request.time`, et les identifiants sont contraints à `^[a-zA-Z0-9_\-]+$` (≤ 128 caractères).
- Les champs immuables (`userId`, `authorUid`, `createdAt`) ne peuvent jamais être altérés après création.

## 2. Les 12 charges utiles hostiles ("Dirty Dozen")
1. **Usurpation d'e-mail admin non vérifié** : Écriture dans `/courses/c1` avec `email: 'anlimouddinehoumadi404@gmail.com'` et `email_verified: false` → `PERMISSION_DENIED`.
2. **Auto-élévation de privilège** : Création de `/admins/<uid>` par un utilisateur authentifié standard → `PERMISSION_DENIED`.
3. **Champ fantôme ("Shadow Field") sur favori** : Création de `/users/<uid>/favorites/f1` contenant un champ supplémentaire `isAdmin: true` → `PERMISSION_DENIED`.
4. **Lecture des favoris d'un autre utilisateur** : `get`/`list` sur `/users/<autreUid>/favorites` par `<uid>` → `PERMISSION_DENIED`.
5. **Lecture des brouillons par un visiteur** : `get` ou `list` sur `/courses` avec `status: 'draft'` par un utilisateur non-admin → `PERMISSION_DENIED`.
6. **Injection d'ID toxique** : Création avec un ID contenant des espaces ou dépassant 128 caractères → `PERMISSION_DENIED`.
7. **Empoisonnement de valeur sur `arabic`** : Création d'un favori avec `arabic` de 5000 caractères (limite 2000) → `PERMISSION_DENIED`.
8. **Modification de `userId` après création** : `update` sur `/users/<uid>` changeant `userId` vers `<autreUid>` → `PERMISSION_DENIED`.
9. **Horodatage forgé côté client** : `create` sur `/users/<uid>/quiz_results/r1` avec `createdAt: "2020-01-01T00:00:00Z"` au lieu de `request.time` → `PERMISSION_DENIED`.
10. **Score de quiz incohérent** : `create` sur `/users/<uid>/quiz_results/r1` avec `score: 50, total: 10` → `PERMISSION_DENIED`.
11. **Options de quiz invalides** : `create` sur `/quiz_questions/q1` avec `options: []` ou `correctIndex: 9` → `PERMISSION_DENIED`.
12. **Écrasement de type sur update** : `update` sur `/courses/c1` remplaçant `title` par un booléen → `PERMISSION_DENIED`.

## 3. Invariants supplémentaires — `/app_releases/{releaseId}`
- Seuls les documents avec `status == 'published'` sont lisibles publiquement (`get`/`list`) ; les versions désactivées (`status == 'disabled'`) sont visibles uniquement par un administrateur vérifié.
- Création, mise à jour (dont désactivation) et suppression réservées exclusivement à `isAdmin()` (`request.auth.token.email_verified == true`).
- `version` (semver strict), `authorUid`, `publishedAt` et `createdAt` sont immuables après création ; `downloadUrl` et `playStoreUrl` sont limitées à `https://` (ou chaîne vide), et `sha256Checksum` à 64 caractères hexadécimaux (ou chaîne vide).
- Charges hostiles rejetées : publication par un non-admin, lien `javascript:` ou `http://`, version non-semver, empreinte SHA-256 invalide, champ fantôme ou modification de `version`/`authorUid`.

## 4. Invariants supplémentaires — Mémorisation (F4) & Tasbeeh (F7)
- Les sous-collections `/users/{userId}/memorization_progress/{itemId}`, `/users/{userId}/tasbeeh_counters/{counterId}` et `/users/{userId}/tasbeeh_sessions/{sessionId}` sont strictement privées (`isOwner(userId)` ou `isAdmin()`), avec `allow list` filtré sur `existing().userId == userId`.
- Toute création exige `isVerified()`, `isValidId()` sur les deux segments, `incoming().keys().hasAll/hasOnly(...)`, `incoming().userId == request.auth.uid` et un horodatage serveur `request.time`.
- Les bornes numériques empêchent les valeurs aberrantes (`surahNumber` 1..114, `startAyah`/`endAyah` 1..286 avec `endAyah >= startAyah`, `targetCount` 1..100000, `currentCount` 0..1000000, `totalLifetime` 0..10000000).
- Les sessions `/tasbeeh_sessions` sont immuables après création (`allow update: if false`).
- Les catégories d'invocations acceptent désormais `Sommeil`, `Réveil`, `Repas` et `Difficultés` en complément des catégories existantes.

## 5. Invariants supplémentaires — Journal d'audit `/security_logs/{logId}`
- Lecture (`get` / `list`) réservée exclusivement à un administrateur vérifié (`isAdmin()`).
- Création réservée à un utilisateur vérifié (`isVerified()`) avec `isValidId(logId)`, `incoming().keys().hasAll/hasOnly(...)`, `incoming().userId == request.auth.uid` et `incoming().createdAt == request.time`.
- Les types d'événements administrateur (`admin_create`, `admin_delete`, `admin_update`) exigent `isAdmin()`.
- Le journal est strictement immuable en ajout seul : `allow update, delete: if false;`.
- Charges hostiles rejetées : lecture par un non-admin, falsification de `userId`, horodatage forgé, événement `admin_delete` écrit par un utilisateur standard, champ fantôme, modification ou suppression d'une entrée existante.
