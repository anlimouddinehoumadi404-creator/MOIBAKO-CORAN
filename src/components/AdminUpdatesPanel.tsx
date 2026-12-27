import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Globe,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppReleaseDoc,
  ReleaseDistributionMode,
} from '../types';
import { CURRENT_APP_VERSION, CURRENT_BUILD_ID } from '../config/appVersion';
import {
  deleteAppRelease,
  fetchAppReleases,
  publishAppRelease,
  setAppReleaseStatus,
  updateAppReleaseDetails,
} from '../lib/appReleasesApi';
import { getReleaseChannelReadiness } from '../lib/distributionChannel';
import {
  formatReleaseDateFr,
  getDistributionModeLabel,
  isSafeHttpsUrl,
  splitLinesToList,
  validateReleaseDraft,
} from '../utils/updateEngine';

interface AdminUpdatesPanelProps {
  onToast: (msg: string) => void;
  onReleaseChanged?: () => Promise<void> | void;
}

export const AdminUpdatesPanel: React.FC<AdminUpdatesPanelProps> = ({
  onToast,
  onReleaseChanged,
}) => {
  const [releases, setReleases] = useState<AppReleaseDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editingReleaseId, setEditingReleaseId] = useState<string | null>(null);

  // Release form state (single centralized record for BOTH APK direct + Google Play + Web)
  const [version, setVersion] = useState('');
  const [title, setTitle] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [addedText, setAddedText] = useState('');
  const [improvedText, setImprovedText] = useState('');
  const [fixedText, setFixedText] = useState('');
  const [removedText, setRemovedText] = useState('');
  const [isMandatory, setIsMandatory] = useState(false);
  const [minSupportedVersion, setMinSupportedVersion] = useState('');
  const [distributionMode, setDistributionMode] = useState<ReleaseDistributionMode>('hybrid');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [playStoreUrl, setPlayStoreUrl] = useState('');
  const [sha256Checksum, setSha256Checksum] = useState('');

  // Inline confirmation modal state
  const [confirmTarget, setConfirmTarget] = useState<{
    action: 'disable' | 'enable' | 'delete';
    release: AppReleaseDoc;
  } | null>(null);

  const loadReleases = useCallback(async () => {
    setLoading(true);
    const res = await fetchAppReleases(true);
    setReleases(res.releases);
    if (res.error) onToast(res.error);
    setLoading(false);
  }, [onToast]);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const resetForm = () => {
    setEditingReleaseId(null);
    setVersion('');
    setTitle('');
    setReleaseNotes('');
    setAddedText('');
    setImprovedText('');
    setFixedText('');
    setRemovedText('');
    setIsMandatory(false);
    setMinSupportedVersion('');
    setDistributionMode('hybrid');
    setDownloadUrl('');
    setPlayStoreUrl('');
    setSha256Checksum('');
  };

  const startEditing = (rel: AppReleaseDoc) => {
    setEditingReleaseId(rel.id);
    setVersion(rel.version);
    setTitle(rel.title);
    setReleaseNotes(rel.releaseNotes);
    setAddedText(rel.addedFeatures.join('\n'));
    setImprovedText(rel.improvements.join('\n'));
    setFixedText(rel.fixes.join('\n'));
    setRemovedText(rel.removedFeatures.join('\n'));
    setIsMandatory(rel.isMandatory);
    setMinSupportedVersion(rel.minSupportedVersion);
    setDistributionMode(rel.distributionMode);
    setDownloadUrl(rel.downloadUrl);
    setPlayStoreUrl(rel.playStoreUrl);
    setSha256Checksum(rel.sha256Checksum);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const draft = {
      version,
      title,
      releaseNotes,
      addedFeatures: splitLinesToList(addedText),
      improvements: splitLinesToList(improvedText),
      fixes: splitLinesToList(fixedText),
      removedFeatures: splitLinesToList(removedText),
      isMandatory,
      minSupportedVersion,
      downloadUrl,
      playStoreUrl,
      sha256Checksum,
      distributionMode,
    };

    const errMsg = validateReleaseDraft(draft);
    if (errMsg) {
      onToast(errMsg);
      return;
    }

    setBusy(true);
    try {
      if (editingReleaseId) {
        await updateAppReleaseDetails(editingReleaseId, draft);
        resetForm();
        await loadReleases();
        await onReleaseChanged?.();
        onToast(`Version v${draft.version} mise à jour (canaux & notes enregistrés).`);
      } else {
        const created = await publishAppRelease(draft);
        resetForm();
        setReleases((prev) => [created, ...prev]);
        await loadReleases();
        await onReleaseChanged?.();
        onToast(`Version v${created.version} publiée dans Firestore.`);
      }
    } catch (err) {
      console.error('Save release failed:', err);
      onToast(
        err instanceof Error
          ? err.message
          : 'Échec de l’enregistrement (vérifiez vos droits administrateur).',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmTarget) return;
    const { action, release } = confirmTarget;
    setBusy(true);
    try {
      if (action === 'delete') {
        await deleteAppRelease(release.id);
        if (editingReleaseId === release.id) resetForm();
        onToast(`Version v${release.version} supprimée.`);
      } else {
        const nextStatus = action === 'disable' ? 'disabled' : 'published';
        await setAppReleaseStatus(release.id, nextStatus);
        onToast(
          nextStatus === 'disabled'
            ? `Version v${release.version} désactivée (les utilisateurs ne seront plus notifiés).`
            : `Version v${release.version} réactivée.`,
        );
      }
      setConfirmTarget(null);
      await loadReleases();
      await onReleaseChanged?.();
    } catch (err) {
      console.error('Release action failed:', err);
      onToast('Action impossible (vérifiez vos droits administrateur).');
    } finally {
      setBusy(false);
    }
  };

  const publishedList = releases.filter((r) => r.status === 'published');
  const apkReadyCount = publishedList.filter((r) => isSafeHttpsUrl(r.downloadUrl)).length;
  const playReadyCount = publishedList.filter((r) => isSafeHttpsUrl(r.playStoreUrl)).length;

  const missingApkHint =
    (distributionMode === 'android_apk' || distributionMode === 'hybrid') &&
    !downloadUrl.trim();
  const missingPlayHint =
    (distributionMode === 'android_play' || distributionMode === 'hybrid') &&
    !playStoreUrl.trim();

  const inputCls =
    'w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)]';

  return (
    <div className="space-y-8" data-testid="admin-updates-panel">
      {/* Live centralized status summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <p className="text-xs text-[var(--text-muted)]">Version actuelle du code</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
            v{CURRENT_APP_VERSION}
          </p>
          <p className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5 truncate">
            Build : {CURRENT_BUILD_ID}
          </p>
        </div>
        <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <p className="text-xs text-[var(--text-muted)]">Versions publiées (unifiées)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--brand-emerald)] tabular-nums">
            {publishedList.length}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {releases.filter((r) => r.status === 'disabled').length} désactivée(s)
          </p>
        </div>
        <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <p className="text-xs text-[var(--text-muted)]">Canal 1 · APK direct prêt</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
            {apkReadyCount}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Lien HTTPS publié</p>
        </div>
        <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <p className="text-xs text-[var(--text-muted)]">Canal 2 · Google Play prêt</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
            {playReadyCount}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Lien Store HTTPS publié</p>
        </div>
      </div>

      {/* Unified publish / edit release form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className={`p-6 border ${
          editingReleaseId ? 'border-[var(--accent-gold)]' : 'border-[var(--border-hairline)]'
        } bg-[var(--bg-surface)] space-y-5`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              {editingReleaseId
                ? `Modifier la version v${version} (canaux & notes)`
                : 'Gestion centralisée — Publier une version (APK direct + Google Play)'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Une seule fiche par version dans Firestore (
              <code className="font-mono">app_releases</code>) partage les notes de publication,
              la compatibilité et le caractère obligatoire entre le téléchargement APK direct,
              Google Play Store et Web/PWA.
            </p>
          </div>
          {editingReleaseId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Annuler l’édition</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Numéro de version (semver) *
            </label>
            <input
              className={`${inputCls} font-mono disabled:opacity-60`}
              placeholder="ex. 1.1.0"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              disabled={Boolean(editingReleaseId)}
              required
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Titre de la mise à jour *
            </label>
            <input
              className={inputCls}
              placeholder="ex. Améliorations audio et hors connexion"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Mode de distribution
            </label>
            <select
              className={inputCls}
              value={distributionMode}
              onChange={(e) => setDistributionMode(e.target.value as ReleaseDistributionMode)}
            >
              <option value="hybrid">Double canal : APK direct + Google Play (+ Web)</option>
              <option value="android_apk">Android — APK officiel direct uniquement</option>
              <option value="android_play">Android — Google Play Store uniquement</option>
              <option value="web_pwa">Web / PWA uniquement (Service Worker)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Version minimale compatible (partagée)
            </label>
            <input
              className={`${inputCls} font-mono`}
              placeholder="ex. 1.0.0"
              value={minSupportedVersion}
              onChange={(e) => setMinSupportedVersion(e.target.value)}
            />
          </div>
        </div>

        {/* Dedicated Dual-Channel Configuration Box */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-subtle)] space-y-3">
            <p className="text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Canal 1 — Téléchargement direct APK (site officiel)</span>
            </p>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                URL HTTPS officielle du fichier .apk signé
              </label>
              <input
                type="url"
                className={inputCls}
                placeholder="https://.../moibako-coran-1.1.0.apk"
                value={downloadUrl}
                onChange={(e) => setDownloadUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                Empreinte SHA-256 (64 caractères hexadécimaux)
              </label>
              <input
                className={`${inputCls} font-mono text-xs`}
                placeholder="Ex. e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
                value={sha256Checksum}
                onChange={(e) => setSha256Checksum(e.target.value)}
              />
            </div>
            {missingApkHint && (
              <p className="text-[11px] text-[var(--accent-gold)]">
                Canal APK non encore renseigné — vous pourrez l’ajouter plus tard en modifiant cette
                version.
              </p>
            )}
          </div>

          <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-subtle)] space-y-3">
            <p className="text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Store className="w-4 h-4 text-[var(--brand-emerald)]" aria-hidden="true" />
              <span>Canal 2 — Google Play Store</span>
            </p>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                URL HTTPS officielle de la fiche Google Play
              </label>
              <input
                type="url"
                className={inputCls}
                placeholder="https://play.google.com/store/apps/details?id=..."
                value={playStoreUrl}
                onChange={(e) => setPlayStoreUrl(e.target.value)}
              />
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Lorsque l’application native Android est installée depuis Google Play, les mises à
              jour intégrées officielles (Play In-App Updates : immédiate si obligatoire, flexible
              si facultative) sont utilisées automatiquement ; sinon l’utilisateur est redirigé vers
              ce lien officiel Google Play.
            </p>
            {missingPlayHint && (
              <p className="text-[11px] text-[var(--accent-gold)]">
                Lien Google Play non encore renseigné — vous pourrez l’ajouter dès validation sur
                Play Console sans dupliquer les notes de version.
              </p>
            )}
          </div>
        </div>

        <label className="flex items-start gap-3 p-3 border border-[var(--border-hairline)] bg-[var(--bg-subtle)] cursor-pointer">
          <input
            type="checkbox"
            checked={isMandatory}
            onChange={(e) => setIsMandatory(e.target.checked)}
            className="mt-0.5 accent-[#E50914]"
          />
          <span className="text-xs text-[var(--text-primary)] leading-relaxed">
            <strong>Mise à jour obligatoire sur les deux canaux</strong> — Désactive « Plus tard »
            et demande le mode immédiat pour Google Play In-App Updates lorsque disponible.
          </span>
        </label>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Notes de mise à jour (communes à l’APK et à Google Play)
          </label>
          <textarea
            className={inputCls}
            rows={2}
            placeholder="Présentation courte des nouveautés de cette version…"
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--brand-emerald)]">
              Fonctionnalités ajoutées (une par ligne)
            </label>
            <textarea
              className={inputCls}
              rows={3}
              placeholder="Ex. Gestion complète des téléchargements hors ligne"
              value={addedText}
              onChange={(e) => setAddedText(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--accent-gold)]">
              Améliorations / modifications (une par ligne)
            </label>
            <textarea
              className={inputCls}
              rows={3}
              placeholder="Ex. Précision GPS améliorée"
              value={improvedText}
              onChange={(e) => setImprovedText(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-primary)]">
              Corrections (une par ligne)
            </label>
            <textarea
              className={inputCls}
              rows={2}
              placeholder="Ex. Correction du rafraîchissement de position"
              value={fixedText}
              onChange={(e) => setFixedText(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#E50914]">
              Fonctionnalités supprimées (une par ligne)
            </label>
            <textarea
              className={inputCls}
              rows={2}
              placeholder="Optionnel"
              value={removedText}
              onChange={(e) => setRemovedText(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>
              {editingReleaseId ? 'Enregistrer les modifications' : 'Publier la nouvelle version'}
            </span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadReleases()}
            className="min-h-[42px] px-4 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Actualiser la liste</span>
          </button>
        </div>
      </form>

      {/* Previous releases list with dual-channel readiness */}
      <div className="space-y-4">
        <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
          Versions enregistrées ({releases.length})
        </h3>

        {loading ? (
          <p className="text-sm text-[var(--text-muted)]">Chargement des versions…</p>
        ) : releases.length === 0 ? (
          <div className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
            Aucune publication personnalisée enregistrée dans Firestore pour le moment. La version
            locale actuellement en ligne est <strong className="font-mono">v{CURRENT_APP_VERSION}</strong>.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {releases.map((rel) => {
              const ready = getReleaseChannelReadiness(rel);
              return (
                <div
                  key={rel.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-semibold text-[var(--text-primary)]">
                        v{rel.version}
                      </span>
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {rel.title}
                      </span>
                      {rel.status === 'published' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand-emerald)]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Publiée
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-gold)]">
                          <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Désactivée
                        </span>
                      )}
                      {rel.isMandatory && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E50914]">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          Obligatoire
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {formatReleaseDateFr(rel.publishedAt)} ·{' '}
                      {getDistributionModeLabel(rel.distributionMode)}
                      {rel.minSupportedVersion ? ` · Min. requise : v${rel.minSupportedVersion}` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          ready.hasApkUrl ? 'text-[var(--brand-emerald)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                        APK direct : {ready.hasApkUrl ? 'Prêt (HTTPS)' : 'Non configuré'}
                      </span>
                      {ready.hasSha256 && (
                        <span className="inline-flex items-center gap-1 text-[var(--brand-emerald)]">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          SHA-256
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 ${
                          ready.hasPlayUrl ? 'text-[var(--brand-emerald)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <Store className="w-3.5 h-3.5" aria-hidden="true" />
                        Google Play : {ready.hasPlayUrl ? 'Prêt (HTTPS)' : 'Non configuré'}
                      </span>
                      {ready.supportsWeb && (
                        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                          Web / PWA
                        </span>
                      )}
                    </div>
                    {rel.releaseNotes && (
                      <p className="text-xs text-[var(--text-secondary)]">{rel.releaseNotes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startEditing(rel)}
                      className="min-h-[36px] px-3 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                      <span>Modifier</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConfirmTarget({
                          action: rel.status === 'published' ? 'disable' : 'enable',
                          release: rel,
                        })
                      }
                      className="min-h-[36px] px-3 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {rel.status === 'published' ? (
                        <>
                          <PauseCircle className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                          <span>Désactiver</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-3.5 h-3.5 text-[var(--brand-emerald)]" aria-hidden="true" />
                          <span>Réactiver</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Supprimer la version ${rel.version}`}
                      onClick={() => setConfirmTarget({ action: 'delete', release: rel })}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[#E50914] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Explicit confirmation dialog */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-4">
            <h4 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {confirmTarget.action === 'delete'
                ? `Supprimer la version v${confirmTarget.release.version} ?`
                : confirmTarget.action === 'disable'
                  ? `Désactiver la version v${confirmTarget.release.version} ?`
                  : `Réactiver la version v${confirmTarget.release.version} ?`}
            </h4>
            <p className="text-sm text-[var(--text-secondary)]">
              {confirmTarget.action === 'delete'
                ? 'Cette publication sera retirée définitivement de Firestore. Les données des utilisateurs ne sont jamais affectées.'
                : confirmTarget.action === 'disable'
                  ? 'Les utilisateurs ne seront plus notifiés sur aucun canal pour cette version. Vous pourrez la réactiver à tout moment.'
                  : 'Cette version redeviendra visible et notifiera à nouveau les utilisateurs concernés sur les canaux actifs.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 border border-[var(--border-hairline)] text-sm cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmAction()}
                className={`px-4 py-2 text-sm font-medium text-white cursor-pointer disabled:opacity-50 ${
                  confirmTarget.action === 'delete'
                    ? 'bg-[#E50914]'
                    : 'bg-[var(--brand-emerald)]'
                }`}
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
