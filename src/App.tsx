import React, { useMemo, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { PersistentAudioBar } from './components/PersistentAudioBar';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useAppUpdates } from './hooks/useAppUpdates';
import { UpdateModal } from './components/UpdateModal';
import { ApkDownloadModal } from './components/ApkDownloadModal';
import { findLatestApkRelease, findLatestPlayStoreRelease } from './utils/updateEngine';
import { HomePage } from './pages/HomePage';
import { QuranPage } from './pages/QuranPage';
import { QuranLibraryPage } from './pages/QuranLibraryPage';
import { RecitersPage } from './pages/RecitersPage';
import { PrayerTimesPage } from './pages/PrayerTimesPage';
import { QiblaPage } from './pages/QiblaPage';
import { CompassQiblaPage } from './pages/CompassQiblaPage';
import { InvocationsPage } from './pages/InvocationsPage';
import { MemorizationPage } from './pages/MemorizationPage';
import { TasbeehPage } from './pages/TasbeehPage';
import { GuidesPage } from './pages/GuidesPage';
import { CoursesPage } from './pages/CoursesPage';
import { StoriesPage } from './pages/StoriesPage';
import { QuizPage } from './pages/QuizPage';
import { FavoritesOfflinePage } from './pages/FavoritesOfflinePage';
import { DownloadsPage } from './pages/DownloadsPage';
import { UpdatesHistoryPage } from './pages/UpdatesHistoryPage';
import { AdminPage } from './pages/AdminPage';

const AppShell: React.FC = () => {
  const { route, navigate, toast, showToast, audio, isAdmin } = useApp();
  const isOnline = useOnlineStatus();
  const updates = useAppUpdates();
  const [apkModalOpen, setApkModalOpen] = useState(false);

  const latestApkRelease = useMemo(() => findLatestApkRelease(updates.releases), [updates.releases]);
  const latestPlayRelease = useMemo(
    () => findLatestPlayStoreRelease(updates.releases),
    [updates.releases],
  );
  const apkVersion = latestApkRelease?.version ?? null;
  const openApkModal = () => setApkModalOpen(true);

  const renderPage = () => {
    switch (route) {
      case 'quran':
        return <QuranPage />;
      case 'library':
        return <QuranLibraryPage />;
      case 'reciters':
        return <RecitersPage />;
      case 'prayer':
        return <PrayerTimesPage />;
      case 'qibla':
        return <QiblaPage />;
      case 'compass':
        return <CompassQiblaPage />;
      case 'invocations':
        return <InvocationsPage />;
      case 'memorization':
        return <MemorizationPage />;
      case 'tasbeeh':
        return <TasbeehPage />;
      case 'guides':
        return <GuidesPage />;
      case 'courses':
        return <CoursesPage />;
      case 'stories':
        return <StoriesPage />;
      case 'quiz':
        return <QuizPage />;
      case 'favorites':
        return <FavoritesOfflinePage />;
      case 'downloads':
        return <DownloadsPage />;
      case 'updates':
        return (
          <UpdatesHistoryPage
            currentVersion={updates.currentVersion}
            currentBuildId={updates.currentBuildId}
            serverInfo={updates.serverInfo}
            releases={updates.releases}
            swStatus={updates.swStatus}
            checking={updates.checking}
            lastCheckedAt={updates.lastCheckedAt}
            checkError={updates.checkError}
            platformKind={updates.platformKind}
            channelInfo={updates.channelInfo}
            pendingUpdate={updates.pendingUpdate}
            confirmedUpdateNotice={updates.confirmedUpdateNotice}
            evaluation={updates.evaluation}
            onChangeChannelPreference={updates.setChannelPreference}
            onClearPendingUpdate={updates.clearPendingUpdate}
            onDismissConfirmedNotice={updates.dismissConfirmedNotice}
            onCheckNow={() => updates.checkForUpdates()}
            onOpenUpdateModal={updates.openUpdateModal}
            onOpenApkModal={openApkModal}
            apkVersion={apkVersion}
            onToast={showToast}
          />
        );
      case 'admin':
        return <AdminPage />;
      case 'home':
      default:
        return <HomePage onOpenApkModal={openApkModal} apkVersion={apkVersion} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar onOpenApkModal={openApkModal} apkVersion={apkVersion} />

      {!isOnline && (
        <div
          role="status"
          className="bg-[#0B0D0C] text-[#D4AF5F] border-b border-[#D4AF5F]/40 px-4 py-2 text-center text-xs font-medium"
        >
          Mode hors connexion — Les sourates enregistrées, guides, invocations, cours et favoris restent accessibles.
        </div>
      )}

      <main className={`flex-1 ${audio.mode !== 'idle' ? 'pb-36 lg:pb-28' : 'pb-16 lg:pb-0'}`}>
        {renderPage()}
      </main>

      <footer className="hidden lg:block border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-[var(--text-primary)]">
              MOIBAKO CORAN
            </p>
            <p>
              Coran : Al-Quran Cloud &amp; Quran.com v4 · Audio : MP3Quran.net v3 · Horaires : AlAdhan API.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <button type="button" onClick={() => navigate('library')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Bibliothèque
            </button>
            <button type="button" onClick={() => navigate('reciters')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Récitateurs
            </button>
            <button type="button" onClick={() => navigate('memorization')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Mémorisation
            </button>
            <button type="button" onClick={() => navigate('tasbeeh')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Tasbeeh
            </button>
            <button type="button" onClick={() => navigate('guides')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Guides
            </button>
            <button type="button" onClick={() => navigate('stories')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Histoires
            </button>
            <button type="button" onClick={() => navigate('quiz')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Quiz
            </button>
            <button type="button" onClick={() => navigate('favorites')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Favoris &amp; Hors ligne
            </button>
            <button type="button" onClick={() => navigate('downloads')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Téléchargements
            </button>
            <button type="button" onClick={() => navigate('updates')} className="hover:text-[var(--text-primary)] cursor-pointer">
              Mises à jour (v{updates.currentVersion})
            </button>
            <button
              type="button"
              onClick={openApkModal}
              className="text-[var(--accent-gold)] hover:text-[var(--text-primary)] font-medium cursor-pointer"
            >
              {apkVersion ? `Télécharger l’APK (v${apkVersion})` : 'Télécharger l’APK'}
            </button>
          </div>
        </div>
      </footer>

      <PersistentAudioBar />

      {updates.shouldShowModal && (
        <UpdateModal
          evaluation={updates.evaluation}
          platformKind={updates.platformKind}
          channelInfo={updates.channelInfo}
          applying={updates.applying}
          onUpdateNow={updates.applyUpdateNow}
          onDismiss={updates.closeUpdateModal}
          onOpenHistory={() => navigate('updates')}
        />
      )}

      {apkModalOpen && (
        <ApkDownloadModal
          apkRelease={latestApkRelease}
          playStoreRelease={latestPlayRelease}
          currentVersion={updates.currentVersion}
          isAdmin={isAdmin}
          onTrackDownload={(channel, targetVer) =>
            updates.recordPendingUpdate(channel, targetVer, null)
          }
          onClose={() => setApkModalOpen(false)}
          onOpenUpdates={() => navigate('updates')}
          onOpenAdmin={() => navigate('admin')}
          onToast={showToast}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed ${
            audio.mode !== 'idle' ? 'bottom-40 lg:bottom-24' : 'bottom-24 lg:bottom-6'
          } left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-[#0B0D0C] text-[#FAF9F6] border border-[#D4AF5F]/50 text-sm whitespace-nowrap max-w-[90vw] truncate`}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
