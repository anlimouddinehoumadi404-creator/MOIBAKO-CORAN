import React, { useState } from 'react';
import {
  BookCheck,
  BookOpen,
  Bookmark,
  Clock,
  Compass,
  Disc,
  Download,
  GraduationCap,
  Headphones,
  HelpCircle,
  Home,
  Library,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import type { AppRoute } from '../types';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from './PWAInstallButton';

const PRIMARY_DESKTOP_LINKS: Array<{ route: AppRoute; label: string }> = [
  { route: 'quran', label: 'Coran' },
  { route: 'library', label: 'Bibliothèque' },
  { route: 'reciters', label: 'Récitateurs' },
  { route: 'prayer', label: 'Prières' },
  { route: 'qibla', label: 'Qibla' },
  { route: 'downloads', label: 'Téléchargements' },
  { route: 'courses', label: 'Savoir' },
];

const SECONDARY_LINKS: Array<{ route: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'home', label: 'Accueil', icon: Home },
  { route: 'quran', label: 'Coran & Lecture', icon: BookOpen },
  { route: 'library', label: 'Bibliothèque de Corans', icon: Library },
  { route: 'reciters', label: 'Récitateurs (Monde)', icon: Headphones },
  { route: 'prayer', label: 'Horaires de prière', icon: Clock },
  { route: 'qibla', label: 'Boussole Qibla', icon: Compass },
  { route: 'compass', label: 'Boussole & Qibla', icon: Compass },
  { route: 'invocations', label: 'Invocations (Douas)', icon: Sparkles },
  { route: 'memorization', label: 'Mémorisation', icon: BookCheck },
  { route: 'tasbeeh', label: 'Tasbeeh', icon: Disc },
  { route: 'guides', label: 'Guides Prière & Wudu', icon: ScrollText },
  { route: 'courses', label: 'Cours islamiques', icon: GraduationCap },
  { route: 'stories', label: 'Histoires authentiques', icon: BookOpen },
  { route: 'quiz', label: 'Quiz éducatifs', icon: HelpCircle },
  { route: 'favorites', label: 'Favoris & Hors ligne', icon: Bookmark },
  { route: 'downloads', label: 'Téléchargements', icon: Download },
  { route: 'updates', label: 'Historique des mises à jour', icon: RefreshCw },
];

const MOBILE_TABS: Array<{ route: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'home', label: 'Accueil', icon: Home },
  { route: 'quran', label: 'Coran', icon: BookOpen },
  { route: 'prayer', label: 'Prières', icon: Clock },
  { route: 'qibla', label: 'Qibla', icon: Compass },
];

const SAVOIR_ROUTES: AppRoute[] = ['courses', 'stories', 'guides', 'quiz'];

interface NavbarProps {
  onOpenApkModal?: () => void;
  apkVersion?: string | null;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenApkModal, apkVersion }) => {
  const { route, navigate, prefs, toggleTheme, user, isAdmin, authBusy, signIn, signOut } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleNav = (r: AppRoute) => {
    navigate(r);
    setMenuOpen(false);
  };

  return (
    <>
      {/* Top Bar — strict 3-zone contract on desktop */}
      <header className="sticky top-0 z-40 h-14 lg:h-16 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            MOIBAKO CORAN
          </button>

          {/* Zone 2: concise single-line desktop nav links */}
          <nav className="hidden lg:flex items-center gap-5 xl:gap-6" aria-label="Navigation principale">
            {PRIMARY_DESKTOP_LINKS.map((link) => {
              const active =
                link.route === 'courses' ? SAVOIR_ROUTES.includes(route) : route === link.route;
              return (
                <button
                  key={link.route}
                  type="button"
                  onClick={() => handleNav(link.route)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--brand-emerald)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {link.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[var(--accent-gold)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action on desktop, compact drawer trigger on mobile */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Ouvrir le menu complet"
              className="hidden lg:inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span>Menu</span>
            </button>

            <button
              type="button"
              onClick={() => (user ? handleNav('favorites') : void signIn())}
              disabled={authBusy}
              className="hidden lg:inline-flex items-center px-4 py-2 text-sm font-medium bg-[var(--brand-emerald)] text-white hover:bg-[var(--brand-emerald-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? 'Mon espace' : 'Connexion'}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (5 thumb-zone items, <= 64px height) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md grid grid-cols-5"
        aria-label="Navigation mobile"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = route === tab.route;
          return (
            <button
              key={tab.route}
              type="button"
              onClick={() => handleNav(tab.route)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer transition-colors ${
                active ? 'text-[var(--brand-emerald)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer transition-colors ${
            SAVOIR_ROUTES.includes(route) ||
            route === 'library' ||
            route === 'reciters' ||
            route === 'invocations' ||
            route === 'memorization' ||
            route === 'tasbeeh' ||
            route === 'compass' ||
            route === 'downloads' ||
            route === 'updates' ||
            route === 'favorites' ||
            route === 'admin'
              ? 'text-[var(--brand-emerald)]'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-medium whitespace-nowrap">Plus</span>
        </button>
      </nav>

      {/* Full Navigation & Settings Drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navigation MOIBAKO CORAN"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-full max-w-sm h-full bg-[var(--bg-surface)] border-l border-[var(--border-hairline)] flex flex-col overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <span className="font-display text-2xl font-bold text-[var(--text-primary)]">
                MOIBAKO CORAN
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Fermer le menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 flex-1 space-y-1">
              {SECONDARY_LINKS.map((item) => {
                const Icon = item.icon;
                const active = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-sm font-medium text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap truncate">{item.label}</span>
                  </button>
                );
              })}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNav('admin')}
                  className={`w-full px-4 py-3 flex items-center gap-3 text-sm font-medium text-left transition-colors cursor-pointer ${
                    route === 'admin'
                      ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  <span>Administration</span>
                </button>
              )}
            </div>

            <div className="p-6 border-t border-[var(--border-hairline)] space-y-3">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full px-4 py-2.5 border border-[var(--border-hairline)] flex items-center justify-between text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <span>{prefs.theme === 'dark' ? 'Mode clair' : 'Mode sombre'}</span>
                {prefs.theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[var(--accent-gold)]" />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--brand-emerald)]" />
                )}
              </button>

              {onOpenApkModal && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenApkModal();
                  }}
                  data-testid="drawer-apk-button"
                  className="w-full px-4 py-2.5 border border-[var(--accent-gold)]/70 bg-[var(--accent-gold-soft)] flex items-center justify-center gap-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)] transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                  <span>{apkVersion ? `Télécharger l’APK (v${apkVersion})` : 'Télécharger l’APK'}</span>
                </button>
              )}

              <PWAInstallButton />

              {user ? (
                <div className="pt-2 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] truncate">
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{user.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void signOut();
                      setMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 border border-[var(--border-hairline)] flex items-center justify-center gap-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Se déconnecter</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void signIn();
                    setMenuOpen(false);
                  }}
                  disabled={authBusy}
                  className="w-full px-4 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] transition-colors cursor-pointer"
                >
                  Se connecter avec Google
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
