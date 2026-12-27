import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type {
  AppRoute,
  AyahItem,
  CloudReciterDoc,
  CloudRecordingDoc,
  CourseItem,
  FavoriteItem,
  InvocationItem,
  ListeningHistoryItem,
  OfflineAudioMeta,
  OfflineEditionMeta,
  PlaybackResumeState,
  QuizQuestionItem,
  QuizResultItem,
  QuranBookmarkItem,
  QuranLibraryPrefs,
  QuranReadingHistoryItem,
  QuranViewMode,
  ReciterProfile,
  StoryItem,
  SurahAudioTrack,
  SurahSummary,
  UserPrefs,
} from '../types';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  testFirestoreConnection,
} from '../lib/firebase';
import { logSecurityEvent } from '../lib/securityAuditApi';
import {
  buildOfflineAudioKey,
  deleteOfflineAudio,
  deleteOfflineEdition,
  getOfflineAudioBlob,
  listCachedSurahNumbers,
  listOfflineAudioMeta,
  listOfflineEditionMeta,
  loadLastRead,
  loadListeningHistory,
  loadLocalBookmarks,
  loadLocalFavorites,
  loadLocalLibraryPrefs,
  loadLocalPrefs,
  loadLocalQuizResults,
  loadLocalReadingHistory,
  loadPlaybackResume,
  saveLastRead,
  saveListeningHistory,
  saveLocalBookmarks,
  saveLocalFavorites,
  saveLocalLibraryPrefs,
  saveLocalPrefs,
  saveLocalQuizResults,
  saveLocalReadingHistory,
  savePlaybackResume,
  type LastReadState,
} from '../lib/offlineStore';
import { fetchSurahList, getAyahAudioUrls, RECITERS } from '../lib/islamicApi';
import {
  downloadSurahAudioOffline,
  fetchWorldwideReciters,
  type DownloadProgress,
} from '../lib/recitersApi';
import { dedupeAndMergeReciters } from '../utils/reciterUtils';
import { mergePagesRead } from '../utils/quranLibraryUtils';
import {
  VERIFIED_COURSES,
  VERIFIED_INVOCATIONS,
  VERIFIED_QUIZ_QUESTIONS,
  VERIFIED_STORIES,
} from '../data/authenticContent';
import { sanitizeDocId } from '../utils/quizEngine';

interface AudioState {
  mode: 'idle' | 'ayah' | 'surah';
  queue: AyahItem[];
  currentIndex: number;
  surahQueue: SurahAudioTrack[];
  surahIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  repeatAyah: boolean;
  playbackRate: number;
  volume: number;
  currentTime: number;
  duration: number;
  error: string | null;
}

interface LibraryOpenRequest {
  editionId?: string;
  surahNumber?: number;
  ayahNumber?: number;
  pageNumber?: number;
  viewMode?: QuranViewMode;
  openReader?: boolean;
}

interface AppContextValue {
  route: AppRoute;
  navigate: (
    route: AppRoute,
    options?: {
      surahNumber?: number;
      reciterId?: string;
      libraryRequest?: LibraryOpenRequest;
    },
  ) => void;
  selectedSurahNumber: number;
  setSelectedSurahNumber: (n: number) => void;
  selectedReciterId: string | null;
  setSelectedReciterId: (id: string | null) => void;
  autoOpenSurah: boolean;
  clearAutoOpenSurah: () => void;
  libraryOpenRequest: LibraryOpenRequest | null;
  clearLibraryOpenRequest: () => void;
  prefs: UserPrefs;
  updatePrefs: (patch: Partial<UserPrefs>) => void;
  toggleTheme: () => void;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authBusy: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  courses: CourseItem[];
  stories: StoryItem[];
  invocations: InvocationItem[];
  quizQuestions: QuizQuestionItem[];
  cloudReciters: CloudReciterDoc[];
  cloudRecordings: CloudRecordingDoc[];
  refreshEditorialContent: () => Promise<void>;
  // Worldwide reciters catalog
  reciters: ReciterProfile[];
  recitersLoading: boolean;
  recitersError: string | null;
  recitersFromCache: boolean;
  loadRecitersCatalog: (forceRefresh?: boolean) => Promise<void>;
  surahCatalog: SurahSummary[];
  // Favorites & quiz history
  favorites: FavoriteItem[];
  isFavorited: (kind: FavoriteItem['kind'], targetId: string) => boolean;
  toggleFavorite: (item: Omit<FavoriteItem, 'id' | 'createdAt'>) => Promise<void>;
  quizResults: QuizResultItem[];
  recordQuizResult: (category: string, score: number, total: number) => Promise<void>;
  // Offline text & audio
  cachedSurahNumbers: number[];
  refreshCachedSurahs: () => Promise<void>;
  offlineAudioList: OfflineAudioMeta[];
  offlineAudioTotalBytes: number;
  refreshOfflineAudio: () => Promise<void>;
  isSurahAudioOffline: (mushafId: string, surahNumber: number) => boolean;
  downloadSurahAudio: (
    params: Omit<SurahAudioTrack, 'offlineKey' | 'isOfflineBlob'>,
    onProgress?: (p: DownloadProgress) => void,
  ) => Promise<OfflineAudioMeta>;
  removeOfflineAudio: (key: string) => Promise<void>;
  playOfflineAudio: (meta: OfflineAudioMeta) => Promise<void>;
  // Reading & listening history
  lastRead: LastReadState | null;
  markLastRead: (surahNumber: number, surahName: string, ayahNumber: number) => void;
  listeningHistory: ListeningHistoryItem[];
  playbackResume: PlaybackResumeState | null;
  resumeLastPlayback: () => Promise<void>;
  // Audio engine
  audio: AudioState;
  currentTrack: AyahItem | null;
  currentSurahTrack: SurahAudioTrack | null;
  playAyahQueue: (queue: AyahItem[], startIndex: number) => void;
  playSurahQueue: (queue: SurahAudioTrack[], startIndex: number, startAtSeconds?: number) => Promise<void>;
  togglePlayPause: () => void;
  playNextAyah: () => void;
  playPrevAyah: () => void;
  seekAudio: (seconds: number) => void;
  stopAudio: () => void;
  setRepeatAyah: (v: boolean) => void;
  setPlaybackRate: (r: number) => void;
  setVolume: (v: number) => void;
  // Quran Library (editions, calligraphies, customization, bookmarks, progress, offline editions)
  libraryPrefs: QuranLibraryPrefs;
  updateLibraryPrefs: (patch: Partial<QuranLibraryPrefs>) => void;
  bookmarks: QuranBookmarkItem[];
  toggleBookmark: (item: Omit<QuranBookmarkItem, 'id' | 'createdAt'>) => Promise<void>;
  updateBookmarkNote: (id: string, note: string) => Promise<void>;
  isBookmarked: (surahNumber: number, ayahNumber: number) => boolean;
  readingHistory: QuranReadingHistoryItem[];
  recordReadingProgress: (entry: Omit<QuranReadingHistoryItem, 'id' | 'updatedAt'>) => void;
  offlineEditions: OfflineEditionMeta[];
  offlineEditionsTotalBytes: number;
  refreshOfflineEditions: () => Promise<void>;
  removeOfflineEdition: (key: string) => Promise<void>;
  toast: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function mergeById<T extends { id: string }>(base: T[], cloud: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of base) map.set(item.id, item);
  for (const item of cloud) map.set(item.id, item);
  return Array.from(map.values());
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [selectedReciterId, setSelectedReciterId] = useState<string | null>(null);
  const [autoOpenSurah, setAutoOpenSurah] = useState<boolean>(false);
  const [prefs, setPrefs] = useState<UserPrefs>(() => loadLocalPrefs());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [cloudCourses, setCloudCourses] = useState<CourseItem[]>([]);
  const [cloudStories, setCloudStories] = useState<StoryItem[]>([]);
  const [cloudInvocations, setCloudInvocations] = useState<InvocationItem[]>([]);
  const [cloudQuiz, setCloudQuiz] = useState<QuizQuestionItem[]>([]);
  const [cloudReciters, setCloudReciters] = useState<CloudReciterDoc[]>([]);
  const [cloudRecordings, setCloudRecordings] = useState<CloudRecordingDoc[]>([]);

  const [apiReciters, setApiReciters] = useState<ReciterProfile[]>([]);
  const [recitersLoading, setRecitersLoading] = useState(false);
  const [recitersError, setRecitersError] = useState<string | null>(null);
  const [recitersFromCache, setRecitersFromCache] = useState(false);
  const recitersLoadedRef = useRef(false);
  const [surahCatalog, setSurahCatalog] = useState<SurahSummary[]>([]);

  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => loadLocalFavorites());
  const [quizResults, setQuizResults] = useState<QuizResultItem[]>(() => loadLocalQuizResults());
  const [cachedSurahNumbers, setCachedSurahNumbers] = useState<number[]>([]);
  const [offlineAudioList, setOfflineAudioList] = useState<OfflineAudioMeta[]>([]);
  const [lastRead, setLastRead] = useState<LastReadState | null>(() => loadLastRead());
  const [listeningHistory, setListeningHistory] = useState<ListeningHistoryItem[]>(() =>
    loadListeningHistory(),
  );
  const [playbackResume, setPlaybackResume] = useState<PlaybackResumeState | null>(() =>
    loadPlaybackResume(),
  );
  const [libraryOpenRequest, setLibraryOpenRequest] = useState<LibraryOpenRequest | null>(null);
  const [libraryPrefs, setLibraryPrefs] = useState<QuranLibraryPrefs>(() => loadLocalLibraryPrefs());
  const [bookmarks, setBookmarks] = useState<QuranBookmarkItem[]>(() => loadLocalBookmarks());
  const [readingHistory, setReadingHistory] = useState<QuranReadingHistoryItem[]>(() =>
    loadLocalReadingHistory(),
  );
  const [offlineEditions, setOfflineEditions] = useState<OfflineEditionMeta[]>([]);
  const librarySyncTimerRef = useRef<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const lastSavedPosRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const [audio, setAudio] = useState<AudioState>({
    mode: 'idle',
    queue: [],
    currentIndex: 0,
    surahQueue: [],
    surahIndex: 0,
    isPlaying: false,
    isLoading: false,
    repeatAyah: false,
    playbackRate: 1,
    volume: 1,
    currentTime: 0,
    duration: 0,
    error: null,
  });
  const audioStateRef = useRef(audio);
  audioStateRef.current = audio;
  const reciterIdRef = useRef(prefs.reciterId);
  reciterIdRef.current = prefs.reciterId;
  const audioAttemptRef = useRef(0);

  const revokeActiveObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  // Theme sync on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [prefs.theme]);

  const refreshCachedSurahs = useCallback(async () => {
    const nums = await listCachedSurahNumbers();
    setCachedSurahNumbers(nums);
  }, []);

  const refreshOfflineAudio = useCallback(async () => {
    const list = await listOfflineAudioMeta();
    setOfflineAudioList(list);
  }, []);

  const refreshOfflineEditions = useCallback(async () => {
    const list = await listOfflineEditionMeta();
    setOfflineEditions(list);
  }, []);

  const loadRecitersCatalog = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh && recitersLoadedRef.current) return;
    setRecitersLoading(true);
    setRecitersError(null);
    try {
      const [res, suwar] = await Promise.all([
        fetchWorldwideReciters(forceRefresh),
        fetchSurahList().catch(() => [] as SurahSummary[]),
      ]);
      setApiReciters(res.reciters);
      setRecitersFromCache(res.fromCache);
      if (suwar.length > 0) setSurahCatalog(suwar);
      recitersLoadedRef.current = true;
    } catch (err) {
      setRecitersError(
        err instanceof Error
          ? `Impossible de charger le catalogue mondial : ${err.message}`
          : 'Impossible de charger le catalogue mondial des récitateurs.',
      );
    } finally {
      setRecitersLoading(false);
    }
  }, []);

  // Startup connectivity check + offline inventories + surah catalog
  useEffect(() => {
    void testFirestoreConnection();
    void refreshCachedSurahs();
    void refreshOfflineAudio();
    void refreshOfflineEditions();
    void fetchSurahList()
      .then((list) => setSurahCatalog(list))
      .catch(() => {});
  }, [refreshCachedSurahs, refreshOfflineAudio, refreshOfflineEditions]);

  // Cleanup any active object URL on unmount
  useEffect(() => {
    return () => {
      revokeActiveObjectUrl();
    };
  }, [revokeActiveObjectUrl]);

  const refreshEditorialContent = useCallback(
    async (adminOverride?: boolean) => {
      const adminMode = adminOverride ?? isAdmin;
      const loadCollection = async <T extends { id: string }>(name: string): Promise<T[]> => {
        try {
          const col = collection(db, name);
          const q = adminMode
            ? query(col, limit(100))
            : query(col, where('status', '==', 'published'), limit(100));
          const snap = await getDocs(q);
          return snap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>), isCloud: true }) as unknown as T,
          );
        } catch (err) {
          console.warn(`Unable to load Firestore collection ${name}:`, err);
          return [];
        }
      };

      const [cList, sList, iList, qList, recList, recdList] = await Promise.all([
        loadCollection<CourseItem>('courses'),
        loadCollection<StoryItem>('stories'),
        loadCollection<InvocationItem>('invocations'),
        loadCollection<QuizQuestionItem>('quiz_questions'),
        loadCollection<CloudReciterDoc>('reciters'),
        loadCollection<CloudRecordingDoc>('recordings'),
      ]);

      setCloudCourses(cList);
      setCloudStories(sList);
      setCloudInvocations(iList);
      setCloudQuiz(qList);
      setCloudReciters(recList);
      setCloudRecordings(recdList);
    },
    [isAdmin],
  );

  // Auth listener + admin check + private user sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      let nextIsAdmin = false;

      if (nextUser && nextUser.emailVerified) {
        if (nextUser.email === BOOTSTRAP_ADMIN_EMAIL) {
          nextIsAdmin = true;
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
            nextIsAdmin = adminSnap.exists();
          } catch {
            nextIsAdmin = false;
          }
        }
      }

      setIsAdmin(nextIsAdmin);
      setAuthReady(true);

      if (nextUser && nextUser.emailVerified) {
        // Load cloud prefs
        try {
          const prefSnap = await getDoc(doc(db, 'users', nextUser.uid));
          if (prefSnap.exists()) {
            const data = prefSnap.data() as Partial<UserPrefs>;
            setPrefs((prev) => {
              const merged = {
                ...prev,
                reciterId: data.reciterId ?? prev.reciterId,
                prayerMethod: data.prayerMethod ?? prev.prayerMethod,
                asrSchool: (data.asrSchool === 1 ? 1 : 0) as 0 | 1,
                theme:
                  data.theme === 'dark' ? 'dark' : data.theme === 'light' ? 'light' : prev.theme,
                arabicFontSize: data.arabicFontSize ?? prev.arabicFontSize,
                cityLabel: data.cityLabel ?? prev.cityLabel,
              };
              saveLocalPrefs(merged);
              return merged;
            });
          }
        } catch (err) {
          console.warn('Could not load user prefs:', err);
        }

        // Load cloud favorites
        try {
          const favQuery = query(
            collection(db, 'users', nextUser.uid, 'favorites'),
            where('userId', '==', nextUser.uid),
            limit(100),
          );
          const favSnap = await getDocs(favQuery);
          const cloudFavs: FavoriteItem[] = favSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              kind: (data.kind as FavoriteItem['kind']) ?? 'ayah',
              targetId: String(data.targetId ?? d.id),
              title: String(data.title ?? ''),
              subtitle: String(data.subtitle ?? ''),
              arabic: String(data.arabic ?? ''),
              excerpt: String(data.excerpt ?? ''),
              createdAt:
                typeof (data.createdAt as { toDate?: () => Date })?.toDate === 'function'
                  ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
                  : new Date().toISOString(),
            };
          });
          setFavorites((prev) => {
            const merged = mergeById(prev, cloudFavs);
            saveLocalFavorites(merged);
            return merged;
          });
        } catch (err) {
          console.warn('Could not load cloud favorites:', err);
        }

        // Load cloud quiz results
        try {
          const resQuery = query(
            collection(db, 'users', nextUser.uid, 'quiz_results'),
            where('userId', '==', nextUser.uid),
            limit(50),
          );
          const resSnap = await getDocs(resQuery);
          const cloudRes: QuizResultItem[] = resSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              category: String(data.category ?? 'Général'),
              score: Number(data.score ?? 0),
              total: Number(data.total ?? 1),
              createdAt:
                typeof (data.createdAt as { toDate?: () => Date })?.toDate === 'function'
                  ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
                  : new Date().toISOString(),
            };
          });
          setQuizResults((prev) => {
            const merged = mergeById(prev, cloudRes);
            saveLocalQuizResults(merged);
            return merged;
          });
        } catch (err) {
          console.warn('Could not load cloud quiz results:', err);
        }

        // Load cloud listening history
        try {
          const histQuery = query(
            collection(db, 'users', nextUser.uid, 'listening_history'),
            where('userId', '==', nextUser.uid),
            limit(60),
          );
          const histSnap = await getDocs(histQuery);
          const cloudHist: ListeningHistoryItem[] = histSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              mode: data.mode === 'surah' ? 'surah' : 'ayah',
              reciterId: String(data.reciterId ?? ''),
              reciterName: String(data.reciterName ?? ''),
              mushafId: String(data.mushafId ?? '') || undefined,
              riwayaLabel: String(data.riwayaLabel ?? '') || undefined,
              surahNumber: Number(data.surahNumber ?? 1),
              surahName: String(data.surahName ?? ''),
              ayahNumber: Number(data.ayahNumber ?? 0) || undefined,
              positionSeconds: Number(data.positionSeconds ?? 0),
              durationSeconds: Number(data.durationSeconds ?? 0),
              updatedAt:
                typeof (data.updatedAt as { toDate?: () => Date })?.toDate === 'function'
                  ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
                  : new Date().toISOString(),
            };
          });
          setListeningHistory((prev) => {
            const merged = mergeById(prev, cloudHist).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt),
            );
            saveListeningHistory(merged);
            return merged;
          });
        } catch (err) {
          console.warn('Could not load cloud listening history:', err);
        }

        // Load cloud Quran Library preferences
        try {
          const libSnap = await getDoc(doc(db, 'users', nextUser.uid, 'library_prefs', 'default'));
          if (libSnap.exists()) {
            const data = libSnap.data() as Partial<QuranLibraryPrefs>;
            setLibraryPrefs((prev) => {
              const mergedPages = Array.from(
                new Set([...(prev.pagesRead ?? []), ...(Array.isArray(data.pagesRead) ? data.pagesRead : [])]),
              )
                .filter((p) => Number.isInteger(p) && p >= 1 && p <= 604)
                .sort((a, b) => a - b);
              const merged: QuranLibraryPrefs = {
                ...prev,
                ...data,
                pagesRead: mergedPages,
              };
              saveLocalLibraryPrefs(merged);
              return merged;
            });
          }
        } catch (err) {
          console.warn('Could not load cloud library prefs:', err);
        }

        // Load cloud bookmarks
        try {
          const bmQuery = query(
            collection(db, 'users', nextUser.uid, 'bookmarks'),
            where('userId', '==', nextUser.uid),
            limit(150),
          );
          const bmSnap = await getDocs(bmQuery);
          const cloudBms: QuranBookmarkItem[] = bmSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              editionId: String(data.editionId ?? 'uthmani_classic'),
              editionTitle: String(data.editionTitle ?? ''),
              surahNumber: Number(data.surahNumber ?? 1),
              surahName: String(data.surahName ?? ''),
              ayahNumber: Number(data.ayahNumber ?? 1),
              pageNumber: Number(data.pageNumber ?? 1),
              arabicSnippet: String(data.arabicSnippet ?? ''),
              translationSnippet: String(data.translationSnippet ?? ''),
              note: String(data.note ?? ''),
              createdAt:
                typeof (data.createdAt as { toDate?: () => Date })?.toDate === 'function'
                  ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
                  : new Date().toISOString(),
            };
          });
          setBookmarks((prev) => {
            const merged = mergeById(prev, cloudBms).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
            saveLocalBookmarks(merged);
            return merged;
          });
        } catch (err) {
          console.warn('Could not load cloud bookmarks:', err);
        }

        // Load cloud reading history
        try {
          const rhQuery = query(
            collection(db, 'users', nextUser.uid, 'reading_history'),
            where('userId', '==', nextUser.uid),
            limit(60),
          );
          const rhSnap = await getDocs(rhQuery);
          const cloudRh: QuranReadingHistoryItem[] = rhSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              editionId: String(data.editionId ?? 'uthmani_classic'),
              editionTitle: String(data.editionTitle ?? ''),
              calligraphy: (data.calligraphy as QuranReadingHistoryItem['calligraphy']) ?? 'uthmani',
              viewMode: data.viewMode === 'page' ? 'page' : 'surah',
              surahNumber: Number(data.surahNumber ?? 1),
              surahName: String(data.surahName ?? ''),
              ayahNumber: Number(data.ayahNumber ?? 1),
              pageNumber: Number(data.pageNumber ?? 1),
              updatedAt:
                typeof (data.updatedAt as { toDate?: () => Date })?.toDate === 'function'
                  ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
                  : new Date().toISOString(),
            };
          });
          setReadingHistory((prev) => {
            const merged = mergeById(prev, cloudRh).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt),
            );
            saveLocalReadingHistory(merged);
            return merged;
          });
        } catch (err) {
          console.warn('Could not load cloud reading history:', err);
        }
      }

      void refreshEditorialContent(nextIsAdmin);
    });
    return unsubscribe;
  }, [refreshEditorialContent]);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      options?: { surahNumber?: number; reciterId?: string; libraryRequest?: LibraryOpenRequest },
    ) => {
      if (options?.surahNumber) {
        setSelectedSurahNumber(options.surahNumber);
        setAutoOpenSurah(true);
      } else if (nextRoute === 'quran') {
        setAutoOpenSurah(false);
      }
      if (options?.reciterId !== undefined) {
        setSelectedReciterId(options.reciterId);
      }
      if (options?.libraryRequest) {
        setLibraryOpenRequest(options.libraryRequest);
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const clearAutoOpenSurah = useCallback(() => {
    setAutoOpenSurah(false);
  }, []);

  const clearLibraryOpenRequest = useCallback(() => {
    setLibraryOpenRequest(null);
  }, []);

  const updatePrefs = useCallback((patch: Partial<UserPrefs>) => {
    setPrefs((prev) => {
      const next: UserPrefs = { ...prev, ...patch };
      saveLocalPrefs(next);
      if (auth.currentUser && auth.currentUser.emailVerified) {
        const uid = auth.currentUser.uid;
        void setDoc(doc(db, 'users', uid), {
          userId: uid,
          reciterId: next.reciterId.slice(0, 64),
          prayerMethod: Math.max(0, Math.min(23, Math.round(next.prayerMethod))),
          asrSchool: next.asrSchool === 1 ? 1 : 0,
          theme: next.theme,
          arabicFontSize: Math.max(20, Math.min(52, Math.round(next.arabicFontSize))),
          cityLabel: next.cityLabel.slice(0, 120),
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('Sync prefs failed:', err));
      }
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    updatePrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' });
  }, [prefs.theme, updatePrefs]);

  const signIn = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      void logSecurityEvent({
        eventType: 'auth_signin',
        severity: 'info',
        target: 'auth:google_popup',
        detail: 'Connexion Google réussie.',
      });
      showToast('Connexion réussie.');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Connexion annulée ou impossible.');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const signOut = useCallback(async () => {
    await logSecurityEvent({
      eventType: 'auth_signout',
      severity: 'info',
      target: 'auth:google_popup',
      detail: 'Déconnexion volontaire de la session.',
    });
    await firebaseSignOut(auth);
    showToast('Vous êtes déconnecté. Vos favoris locaux restent accessibles.');
  }, [showToast]);

  const isFavorited = useCallback(
    (kind: FavoriteItem['kind'], targetId: string) =>
      favorites.some((f) => f.kind === kind && f.targetId === targetId),
    [favorites],
  );

  const toggleFavorite = useCallback(
    async (item: Omit<FavoriteItem, 'id' | 'createdAt'>) => {
      const id = sanitizeDocId(`${item.kind}_${item.targetId}`);
      const exists = favorites.some((f) => f.id === id);

      if (exists) {
        setFavorites((prev) => {
          const next = prev.filter((f) => f.id !== id);
          saveLocalFavorites(next);
          return next;
        });
        if (auth.currentUser && auth.currentUser.emailVerified) {
          const path = `users/${auth.currentUser.uid}/favorites/${id}`;
          try {
            await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'favorites', id));
          } catch (err) {
            console.error('Favorite delete sync failed:', path, err);
            showToast('Supprimé localement (synchronisation cloud impossible).');
            return;
          }
        }
        showToast('Retiré des favoris.');
      } else {
        const nextItem: FavoriteItem = {
          ...item,
          id,
          createdAt: new Date().toISOString(),
        };
        setFavorites((prev) => {
          const next = [nextItem, ...prev.filter((f) => f.id !== id)];
          saveLocalFavorites(next);
          return next;
        });
        if (auth.currentUser && auth.currentUser.emailVerified) {
          const uid = auth.currentUser.uid;
          const path = `users/${uid}/favorites/${id}`;
          try {
            await setDoc(doc(db, 'users', uid, 'favorites', id), {
              userId: uid,
              kind: item.kind,
              targetId: item.targetId.slice(0, 128),
              title: item.title.slice(0, 200),
              subtitle: item.subtitle.slice(0, 200),
              arabic: item.arabic.slice(0, 2000),
              excerpt: item.excerpt.slice(0, 1000),
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            console.error('Favorite create sync failed:', path, err);
            showToast('Enregistré localement (synchronisation cloud impossible).');
            return;
          }
        }
        showToast('Ajouté aux favoris.');
      }
    },
    [favorites, showToast],
  );

  const recordQuizResult = useCallback(async (category: string, score: number, total: number) => {
    const id = sanitizeDocId(`quiz_${Date.now()}`);
    const entry: QuizResultItem = {
      id,
      category: category.slice(0, 64),
      score,
      total,
      createdAt: new Date().toISOString(),
    };
    setQuizResults((prev) => {
      const next = [entry, ...prev].slice(0, 50);
      saveLocalQuizResults(next);
      return next;
    });
    if (auth.currentUser && auth.currentUser.emailVerified) {
      const uid = auth.currentUser.uid;
      try {
        await setDoc(doc(db, 'users', uid, 'quiz_results', id), {
          userId: uid,
          category: entry.category,
          score: Math.max(0, Math.min(total, score)),
          total: Math.max(1, Math.min(100, total)),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Quiz result sync failed:', err);
      }
    }
  }, []);

  const markLastRead = useCallback((surahNumber: number, surahName: string, ayahNumber: number) => {
    const state: LastReadState = {
      surahNumber,
      surahName,
      ayahNumber,
      updatedAt: new Date().toISOString(),
    };
    setLastRead(state);
    saveLastRead(state);
  }, []);

  const recordListeningEvent = useCallback(
    (entry: Omit<ListeningHistoryItem, 'id' | 'updatedAt'> & { audioUrl?: string; mushafLabel?: string; surahArabicName?: string }) => {
      const id = sanitizeDocId(
        entry.mode === 'surah'
          ? `surah_${entry.mushafId ?? entry.reciterId}_${entry.surahNumber}`
          : `ayah_${entry.reciterId}_${entry.surahNumber}`,
      );
      const nowIso = new Date().toISOString();
      const item: ListeningHistoryItem = {
        id,
        mode: entry.mode,
        reciterId: entry.reciterId,
        reciterName: entry.reciterName,
        mushafId: entry.mushafId,
        riwayaLabel: entry.riwayaLabel,
        surahNumber: entry.surahNumber,
        surahName: entry.surahName,
        ayahNumber: entry.ayahNumber,
        positionSeconds: Math.max(0, Math.floor(entry.positionSeconds)),
        durationSeconds: Math.max(0, Math.floor(entry.durationSeconds)),
        updatedAt: nowIso,
      };

      setListeningHistory((prev) => {
        const next = [item, ...prev.filter((h) => h.id !== id)].slice(0, 60);
        saveListeningHistory(next);
        return next;
      });

      const resume: PlaybackResumeState = {
        mode: entry.mode,
        reciterId: entry.reciterId,
        reciterName: entry.reciterName,
        mushafId: entry.mushafId,
        mushafLabel: entry.mushafLabel,
        riwayaLabel: entry.riwayaLabel,
        surahNumber: entry.surahNumber,
        surahName: entry.surahName,
        surahArabicName: entry.surahArabicName,
        ayahNumber: entry.ayahNumber,
        audioUrl: entry.audioUrl,
        positionSeconds: item.positionSeconds,
        durationSeconds: item.durationSeconds,
        updatedAt: nowIso,
      };
      setPlaybackResume(resume);
      savePlaybackResume(resume);

      if (auth.currentUser && auth.currentUser.emailVerified) {
        const uid = auth.currentUser.uid;
        void setDoc(doc(db, 'users', uid, 'listening_history', id), {
          userId: uid,
          mode: item.mode,
          reciterId: item.reciterId.slice(0, 128),
          reciterName: item.reciterName.slice(0, 160),
          mushafId: (item.mushafId ?? '').slice(0, 128),
          riwayaLabel: (item.riwayaLabel ?? '').slice(0, 120),
          surahNumber: Math.max(1, Math.min(114, Math.round(item.surahNumber))),
          surahName: item.surahName.slice(0, 120),
          ayahNumber: Math.max(0, Math.min(286, Math.round(item.ayahNumber ?? 0))),
          positionSeconds: Math.min(43200, item.positionSeconds),
          durationSeconds: Math.min(43200, item.durationSeconds),
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('Listening history sync failed:', err));
      }
    },
    [],
  );

  // Sync MediaSession metadata for background/lock-screen playback controls
  const updateMediaSession = useCallback(
    (title: string, artist: string, album: string) => {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album,
        });
      } catch {
        // Ignore unsupported browsers
      }
    },
    [],
  );

  const ensureAudioElement = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    return audioRef.current;
  }, []);

  const attachCommonTimeHandlers = useCallback(
    (el: HTMLAudioElement, attemptId: number) => {
      el.ontimeupdate = () => {
        if (attemptId !== audioAttemptRef.current) return;
        const t = el.currentTime || 0;
        const d = Number.isFinite(el.duration) ? el.duration : 0;
        setAudio((prev) => ({ ...prev, currentTime: t, duration: d }));
        // Save resume position every ~5 seconds (never every frame)
        if (Math.abs(t - lastSavedPosRef.current) >= 5) {
          lastSavedPosRef.current = t;
          const st = audioStateRef.current;
          if (st.mode === 'surah') {
            const track = st.surahQueue[st.surahIndex];
            if (track) {
              recordListeningEvent({
                mode: 'surah',
                reciterId: track.reciterId,
                reciterName: track.reciterName,
                mushafId: track.mushafId,
                mushafLabel: track.mushafLabel,
                riwayaLabel: track.riwayaLabel,
                surahNumber: track.surahNumber,
                surahName: track.surahName,
                surahArabicName: track.surahArabicName,
                audioUrl: track.url,
                positionSeconds: t,
                durationSeconds: d,
              });
            }
          }
        }
      };

      el.onloadedmetadata = () => {
        if (attemptId !== audioAttemptRef.current) return;
        setAudio((prev) => ({
          ...prev,
          duration: Number.isFinite(el.duration) ? el.duration : 0,
        }));
      };
    },
    [recordListeningEvent],
  );

  // ---- Mode 1: Verse-by-Verse Playback (Quran reader, preserved seamlessly) ----
  const startAudioForIndex = useCallback(
    (queue: AyahItem[], index: number, reciterId: string, candidateIndex = 0) => {
      const track = queue[index];
      if (!track) return;

      const candidates = getAyahAudioUrls(reciterId, track.number);
      const srcUrl = candidates[candidateIndex];
      if (!srcUrl) {
        setAudio((prev) => ({
          ...prev,
          isPlaying: false,
          isLoading: false,
          error: 'Flux audio indisponible (vérifiez votre connexion internet).',
        }));
        return;
      }

      revokeActiveObjectUrl();
      const el = ensureAudioElement();
      const attemptId = ++audioAttemptRef.current;
      el.pause();
      el.src = srcUrl;
      el.playbackRate = audioStateRef.current.playbackRate;
      el.volume = audioStateRef.current.volume;
      attachCommonTimeHandlers(el, attemptId);

      const reciterName = RECITERS.find((r) => r.id === reciterId)?.name ?? reciterId;
      markLastRead(track.surahNumber, track.surahFrenchName, track.numberInSurah);
      updateMediaSession(
        `${track.surahFrenchName} · Verset ${track.numberInSurah}`,
        reciterName,
        'MOIBAKO CORAN',
      );
      recordListeningEvent({
        mode: 'ayah',
        reciterId,
        reciterName,
        surahNumber: track.surahNumber,
        surahName: track.surahFrenchName,
        surahArabicName: track.surahName,
        ayahNumber: track.numberInSurah,
        positionSeconds: 0,
        durationSeconds: 0,
      });

      setAudio((prev) => ({
        ...prev,
        mode: 'ayah',
        queue,
        currentIndex: index,
        surahQueue: [],
        surahIndex: 0,
        isLoading: true,
        isPlaying: true,
        currentTime: 0,
        duration: 0,
        error: null,
      }));

      el.onended = () => {
        if (attemptId !== audioAttemptRef.current) return;
        const cur = audioStateRef.current;
        if (cur.repeatAyah) {
          el.currentTime = 0;
          void el.play().catch(() => {});
          return;
        }
        if (cur.currentIndex + 1 < cur.queue.length) {
          startAudioForIndex(cur.queue, cur.currentIndex + 1, reciterIdRef.current, 0);
        } else {
          setAudio((prev) => ({ ...prev, isPlaying: false, isLoading: false }));
        }
      };

      el.oncanplay = () => {
        if (attemptId !== audioAttemptRef.current) return;
        setAudio((prev) => ({ ...prev, isLoading: false }));
      };

      el.onerror = () => {
        if (attemptId !== audioAttemptRef.current) return;
        if (candidateIndex + 1 < candidates.length) {
          startAudioForIndex(queue, index, reciterId, candidateIndex + 1);
          return;
        }
        setAudio((prev) => ({
          ...prev,
          isPlaying: false,
          isLoading: false,
          error: 'Flux audio indisponible (vérifiez votre connexion internet).',
        }));
      };

      void el.play().catch((err: unknown) => {
        if (attemptId !== audioAttemptRef.current) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          setAudio((prev) => ({
            ...prev,
            isPlaying: false,
            isLoading: false,
            error: 'Lecture bloquée par le navigateur. Touchez Lire pour relancer.',
          }));
        } else if (name === 'AbortError') {
          // Superseded
        } else if (candidateIndex + 1 < candidates.length) {
          startAudioForIndex(queue, index, reciterId, candidateIndex + 1);
        } else {
          setAudio((prev) => ({
            ...prev,
            isPlaying: false,
            isLoading: false,
            error: 'Flux audio indisponible (vérifiez votre connexion internet).',
          }));
        }
      });
    },
    [
      attachCommonTimeHandlers,
      ensureAudioElement,
      markLastRead,
      recordListeningEvent,
      revokeActiveObjectUrl,
      updateMediaSession,
    ],
  );

  // ---- Mode 2: Full-Surah MP3 Playback (online stream OR offline IndexedDB Blob!) ----
  const startSurahAtIndex = useCallback(
    async (queue: SurahAudioTrack[], index: number, startAtSeconds = 0) => {
      const baseTrack = queue[index];
      if (!baseTrack) return;

      const el = ensureAudioElement();
      const attemptId = ++audioAttemptRef.current;
      el.pause();
      revokeActiveObjectUrl();

      // Check real offline Blob first
      let playSrc = baseTrack.url;
      let isOfflineBlob = false;
      const offlineEntry = await getOfflineAudioBlob(baseTrack.offlineKey);
      if (attemptId !== audioAttemptRef.current) return;
      if (offlineEntry?.blob) {
        playSrc = URL.createObjectURL(offlineEntry.blob);
        objectUrlRef.current = playSrc;
        isOfflineBlob = true;
      }

      const activeTrack: SurahAudioTrack = { ...baseTrack, isOfflineBlob };
      const updatedQueue = queue.map((item, idx) => (idx === index ? activeTrack : item));
      lastSavedPosRef.current = startAtSeconds;

      el.src = playSrc;
      el.playbackRate = audioStateRef.current.playbackRate;
      el.volume = audioStateRef.current.volume;
      attachCommonTimeHandlers(el, attemptId);

      markLastRead(activeTrack.surahNumber, activeTrack.surahName, 1);
      updateMediaSession(
        `${activeTrack.surahNumber}. ${activeTrack.surahName}`,
        `${activeTrack.reciterName} (${activeTrack.riwayaLabel})`,
        'MOIBAKO CORAN',
      );
      recordListeningEvent({
        mode: 'surah',
        reciterId: activeTrack.reciterId,
        reciterName: activeTrack.reciterName,
        mushafId: activeTrack.mushafId,
        mushafLabel: activeTrack.mushafLabel,
        riwayaLabel: activeTrack.riwayaLabel,
        surahNumber: activeTrack.surahNumber,
        surahName: activeTrack.surahName,
        surahArabicName: activeTrack.surahArabicName,
        audioUrl: activeTrack.url,
        positionSeconds: startAtSeconds,
        durationSeconds: 0,
      });

      setAudio((prev) => ({
        ...prev,
        mode: 'surah',
        queue: [],
        currentIndex: 0,
        surahQueue: updatedQueue,
        surahIndex: index,
        isLoading: true,
        isPlaying: true,
        currentTime: startAtSeconds,
        duration: 0,
        error: null,
      }));

      el.oncanplay = () => {
        if (attemptId !== audioAttemptRef.current) return;
        if (startAtSeconds > 0 && el.currentTime < 1 && Number.isFinite(el.duration) && startAtSeconds < el.duration) {
          el.currentTime = startAtSeconds;
        }
        setAudio((prev) => ({ ...prev, isLoading: false }));
      };

      el.onended = () => {
        if (attemptId !== audioAttemptRef.current) return;
        const cur = audioStateRef.current;
        if (cur.repeatAyah) {
          el.currentTime = 0;
          void el.play().catch(() => {});
          return;
        }
        if (cur.surahIndex + 1 < cur.surahQueue.length) {
          void startSurahAtIndex(cur.surahQueue, cur.surahIndex + 1, 0);
        } else {
          setAudio((prev) => ({ ...prev, isPlaying: false, isLoading: false }));
        }
      };

      el.onerror = () => {
        if (attemptId !== audioAttemptRef.current) return;
        setAudio((prev) => ({
          ...prev,
          isPlaying: false,
          isLoading: false,
          error: isOfflineBlob
            ? 'Fichier hors ligne corrompu ou illisible.'
            : 'Impossible de lire cette sourate (connexion ou lien audio indisponible).',
        }));
      };

      void el.play().catch((err: unknown) => {
        if (attemptId !== audioAttemptRef.current) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          setAudio((prev) => ({
            ...prev,
            isPlaying: false,
            isLoading: false,
            error: 'Lecture bloquée par le navigateur. Touchez Lire pour relancer.',
          }));
        } else if (name === 'AbortError') {
          // Superseded
        } else {
          setAudio((prev) => ({
            ...prev,
            isPlaying: false,
            isLoading: false,
            error: 'Impossible de lire cette sourate (connexion ou lien audio indisponible).',
          }));
        }
      });
    },
    [
      attachCommonTimeHandlers,
      ensureAudioElement,
      markLastRead,
      recordListeningEvent,
      revokeActiveObjectUrl,
      updateMediaSession,
    ],
  );

  // Switch active verse-by-verse stream immediately when user changes reciter
  const prevReciterRef = useRef(prefs.reciterId);
  useEffect(() => {
    if (prevReciterRef.current === prefs.reciterId) return;
    prevReciterRef.current = prefs.reciterId;
    const cur = audioStateRef.current;
    if (cur.mode === 'ayah' && cur.queue.length > 0 && cur.isPlaying) {
      startAudioForIndex(cur.queue, cur.currentIndex, prefs.reciterId, 0);
    }
  }, [prefs.reciterId, startAudioForIndex]);

  const playAyahQueue = useCallback(
    (queue: AyahItem[], startIndex: number) => {
      startAudioForIndex(queue, startIndex, prefs.reciterId, 0);
    },
    [prefs.reciterId, startAudioForIndex],
  );

  const playSurahQueue = useCallback(
    async (queue: SurahAudioTrack[], startIndex: number, startAtSeconds = 0) => {
      await startSurahAtIndex(queue, startIndex, startAtSeconds);
    },
    [startSurahAtIndex],
  );

  const togglePlayPause = useCallback(() => {
    const el = audioRef.current;
    const cur = audioStateRef.current;
    if (!el || cur.mode === 'idle') return;
    if (cur.isPlaying) {
      el.pause();
      setAudio((prev) => ({ ...prev, isPlaying: false }));
      if (cur.mode === 'surah') {
        const track = cur.surahQueue[cur.surahIndex];
        if (track) {
          recordListeningEvent({
            mode: 'surah',
            reciterId: track.reciterId,
            reciterName: track.reciterName,
            mushafId: track.mushafId,
            mushafLabel: track.mushafLabel,
            riwayaLabel: track.riwayaLabel,
            surahNumber: track.surahNumber,
            surahName: track.surahName,
            surahArabicName: track.surahArabicName,
            audioUrl: track.url,
            positionSeconds: el.currentTime || 0,
            durationSeconds: Number.isFinite(el.duration) ? el.duration : 0,
          });
        }
      }
    } else {
      void el
        .play()
        .then(() => {
          setAudio((prev) => ({ ...prev, isPlaying: true, error: null }));
        })
        .catch(() => {
          if (cur.mode === 'ayah') {
            startAudioForIndex(cur.queue, cur.currentIndex, prefs.reciterId);
          } else if (cur.mode === 'surah') {
            void startSurahAtIndex(cur.surahQueue, cur.surahIndex, el.currentTime || 0);
          }
        });
    }
  }, [prefs.reciterId, recordListeningEvent, startAudioForIndex, startSurahAtIndex]);

  const playNextAyah = useCallback(() => {
    const cur = audioStateRef.current;
    if (cur.mode === 'ayah' && cur.currentIndex + 1 < cur.queue.length) {
      startAudioForIndex(cur.queue, cur.currentIndex + 1, prefs.reciterId);
    } else if (cur.mode === 'surah' && cur.surahIndex + 1 < cur.surahQueue.length) {
      void startSurahAtIndex(cur.surahQueue, cur.surahIndex + 1, 0);
    }
  }, [prefs.reciterId, startAudioForIndex, startSurahAtIndex]);

  const playPrevAyah = useCallback(() => {
    const cur = audioStateRef.current;
    if (cur.mode === 'ayah' && cur.currentIndex > 0) {
      startAudioForIndex(cur.queue, cur.currentIndex - 1, prefs.reciterId);
    } else if (cur.mode === 'surah') {
      if ((audioRef.current?.currentTime ?? 0) > 4) {
        if (audioRef.current) audioRef.current.currentTime = 0;
        setAudio((prev) => ({ ...prev, currentTime: 0 }));
      } else if (cur.surahIndex > 0) {
        void startSurahAtIndex(cur.surahQueue, cur.surahIndex - 1, 0);
      }
    }
  }, [prefs.reciterId, startAudioForIndex, startSurahAtIndex]);

  const seekAudio = useCallback((seconds: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(seconds)) return;
    const max = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : seconds;
    const clamped = Math.max(0, Math.min(max, seconds));
    el.currentTime = clamped;
    setAudio((prev) => ({ ...prev, currentTime: clamped }));
  }, []);

  const stopAudio = useCallback(() => {
    ++audioAttemptRef.current;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    revokeActiveObjectUrl();
    setAudio((prev) => ({
      ...prev,
      mode: 'idle',
      queue: [],
      currentIndex: 0,
      surahQueue: [],
      surahIndex: 0,
      isPlaying: false,
      isLoading: false,
      currentTime: 0,
      duration: 0,
      error: null,
    }));
  }, [revokeActiveObjectUrl]);

  const setRepeatAyah = useCallback((v: boolean) => {
    setAudio((prev) => ({ ...prev, repeatAyah: v }));
  }, []);

  const setPlaybackRate = useCallback((r: number) => {
    if (audioRef.current) audioRef.current.playbackRate = r;
    setAudio((prev) => ({ ...prev, playbackRate: r }));
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1));
    if (audioRef.current) audioRef.current.volume = clamped;
    setAudio((prev) => ({ ...prev, volume: clamped }));
  }, []);

  // Wire MediaSession action handlers once
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler('play', () => togglePlayPause());
      ms.setActionHandler('pause', () => togglePlayPause());
      ms.setActionHandler('previoustrack', () => playPrevAyah());
      ms.setActionHandler('nexttrack', () => playNextAyah());
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekAudio(details.seekTime);
      });
    } catch {
      // Ignore browsers that reject individual handlers
    }
  }, [playNextAyah, playPrevAyah, seekAudio, togglePlayPause]);

  // Offline audio actions
  const offlineKeysSet = useMemo(
    () => new Set(offlineAudioList.map((item) => item.key)),
    [offlineAudioList],
  );

  const offlineAudioTotalBytes = useMemo(
    () => offlineAudioList.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [offlineAudioList],
  );

  const isSurahAudioOffline = useCallback(
    (mushafId: string, surahNumber: number) =>
      offlineKeysSet.has(buildOfflineAudioKey(mushafId, surahNumber)),
    [offlineKeysSet],
  );

  const downloadSurahAudio = useCallback(
    async (
      params: Omit<SurahAudioTrack, 'offlineKey' | 'isOfflineBlob'>,
      onProgress?: (p: DownloadProgress) => void,
    ) => {
      const meta = await downloadSurahAudioOffline(params, onProgress);
      await refreshOfflineAudio();
      showToast(`Sourate ${params.surahNumber} téléchargée pour l’écoute hors ligne.`);
      return meta;
    },
    [refreshOfflineAudio, showToast],
  );

  const removeOfflineAudio = useCallback(
    async (key: string) => {
      await deleteOfflineAudio(key);
      await refreshOfflineAudio();
      showToast('Audio hors ligne supprimé.');
    },
    [refreshOfflineAudio, showToast],
  );

  const playOfflineAudio = useCallback(
    async (meta: OfflineAudioMeta) => {
      const track: SurahAudioTrack = {
        reciterId: meta.reciterId,
        reciterName: meta.reciterName,
        mushafId: meta.mushafId,
        mushafLabel: meta.mushafLabel,
        riwayaLabel: meta.riwayaLabel,
        surahNumber: meta.surahNumber,
        surahName: meta.surahName,
        surahArabicName: meta.surahArabicName,
        url: meta.sourceUrl,
        offlineKey: meta.key,
        isOfflineBlob: true,
        sourceName: meta.sourceName,
        licenseNote: meta.licenseNote,
      };
      await startSurahAtIndex([track], 0, 0);
    },
    [startSurahAtIndex],
  );

  const resumeLastPlayback = useCallback(async () => {
    if (!playbackResume) return;
    if (playbackResume.mode === 'surah' && playbackResume.audioUrl && playbackResume.mushafId) {
      const track: SurahAudioTrack = {
        reciterId: playbackResume.reciterId,
        reciterName: playbackResume.reciterName,
        mushafId: playbackResume.mushafId,
        mushafLabel: playbackResume.mushafLabel ?? playbackResume.riwayaLabel ?? 'Récitation',
        riwayaLabel: playbackResume.riwayaLabel ?? 'Non précisée',
        surahNumber: playbackResume.surahNumber,
        surahName: playbackResume.surahName,
        surahArabicName: playbackResume.surahArabicName ?? '',
        url: playbackResume.audioUrl,
        offlineKey: buildOfflineAudioKey(playbackResume.mushafId, playbackResume.surahNumber),
        sourceName: 'Reprise de lecture',
        licenseNote: '',
      };
      await startSurahAtIndex([track], 0, playbackResume.positionSeconds);
    } else {
      navigate('quran', { surahNumber: playbackResume.surahNumber });
    }
  }, [navigate, playbackResume, startSurahAtIndex]);

  // Merge verified baseline content with cloud CMS documents
  const courses = useMemo(() => mergeById(VERIFIED_COURSES, cloudCourses), [cloudCourses]);
  const stories = useMemo(() => mergeById(VERIFIED_STORIES, cloudStories), [cloudStories]);
  const invocations = useMemo(
    () => mergeById(VERIFIED_INVOCATIONS, cloudInvocations),
    [cloudInvocations],
  );
  const quizQuestions = useMemo(
    () => mergeById(VERIFIED_QUIZ_QUESTIONS, cloudQuiz),
    [cloudQuiz],
  );

  const reciters = useMemo(
    () => dedupeAndMergeReciters(apiReciters, cloudReciters, cloudRecordings),
    [apiReciters, cloudReciters, cloudRecordings],
  );

  const currentTrack = audio.mode === 'ayah' ? (audio.queue[audio.currentIndex] ?? null) : null;
  const currentSurahTrack =
    audio.mode === 'surah' ? (audio.surahQueue[audio.surahIndex] ?? null) : null;

  // ---- Quran Library Actions (debounced Firestore sync) ----
  const syncLibraryPrefsToCloud = useCallback((next: QuranLibraryPrefs) => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) return;
    if (librarySyncTimerRef.current) window.clearTimeout(librarySyncTimerRef.current);
    librarySyncTimerRef.current = window.setTimeout(() => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const safePages = Array.from(
        new Set(next.pagesRead.filter((p) => Number.isInteger(p) && p >= 1 && p <= 604)),
      ).slice(0, 604);
      void setDoc(doc(db, 'users', uid, 'library_prefs', 'default'), {
        userId: uid,
        selectedEditionId: next.selectedEditionId.slice(0, 80),
        calligraphy: next.calligraphy,
        format: next.format,
        viewMode: next.viewMode,
        arabicFont: next.arabicFont,
        arabicFontSize: Math.max(18, Math.min(56, Math.round(next.arabicFontSize))),
        translationFontSize: Math.max(12, Math.min(28, Math.round(next.translationFontSize))),
        lineHeight: Math.max(1.5, Math.min(3.6, Number(next.lineHeight.toFixed(2)))),
        surface: next.surface,
        textColorMode: next.textColorMode,
        primaryTranslation: next.primaryTranslation.slice(0, 64),
        secondaryTranslation: next.secondaryTranslation.slice(0, 64),
        sideBySide: Boolean(next.sideBySide),
        showTransliteration: Boolean(next.showTransliteration),
        showWordByWord: Boolean(next.showWordByWord),
        tafsirId: next.tafsirId.slice(0, 64),
        lastEditionId: next.lastEditionId.slice(0, 80),
        lastSurahNumber: Math.max(1, Math.min(114, Math.round(next.lastSurahNumber))),
        lastAyahNumber: Math.max(1, Math.min(286, Math.round(next.lastAyahNumber))),
        lastPageNumber: Math.max(1, Math.min(604, Math.round(next.lastPageNumber))),
        pagesRead: safePages,
        updatedAt: serverTimestamp(),
      }).catch((err) => console.warn('Sync library prefs failed:', err));
    }, 1200);
  }, []);

  const updateLibraryPrefs = useCallback(
    (patch: Partial<QuranLibraryPrefs>) => {
      setLibraryPrefs((prev) => {
        const next: QuranLibraryPrefs = { ...prev, ...patch };
        saveLocalLibraryPrefs(next);
        syncLibraryPrefsToCloud(next);
        return next;
      });
    },
    [syncLibraryPrefsToCloud],
  );

  const isBookmarked = useCallback(
    (surahNumber: number, ayahNumber: number) =>
      bookmarks.some((b) => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber),
    [bookmarks],
  );

  const toggleBookmark = useCallback(
    async (item: Omit<QuranBookmarkItem, 'id' | 'createdAt'>) => {
      const id = sanitizeDocId(`bm_${item.surahNumber}_${item.ayahNumber}`);
      const exists = bookmarks.some((b) => b.id === id);

      if (exists) {
        setBookmarks((prev) => {
          const next = prev.filter((b) => b.id !== id);
          saveLocalBookmarks(next);
          return next;
        });
        if (auth.currentUser && auth.currentUser.emailVerified) {
          try {
            await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'bookmarks', id));
          } catch (err) {
            console.warn('Bookmark delete sync failed:', err);
          }
        }
        showToast(`Signet retiré (${item.surahName} ${item.surahNumber}:${item.ayahNumber}).`);
      } else {
        const nextItem: QuranBookmarkItem = {
          ...item,
          id,
          note: (item.note ?? '').slice(0, 500),
          createdAt: new Date().toISOString(),
        };
        setBookmarks((prev) => {
          const next = [nextItem, ...prev.filter((b) => b.id !== id)];
          saveLocalBookmarks(next);
          return next;
        });
        if (auth.currentUser && auth.currentUser.emailVerified) {
          const uid = auth.currentUser.uid;
          try {
            await setDoc(doc(db, 'users', uid, 'bookmarks', id), {
              userId: uid,
              editionId: nextItem.editionId.slice(0, 80),
              editionTitle: nextItem.editionTitle.slice(0, 160),
              surahNumber: Math.max(1, Math.min(114, Math.round(nextItem.surahNumber))),
              surahName: nextItem.surahName.slice(0, 120),
              ayahNumber: Math.max(1, Math.min(286, Math.round(nextItem.ayahNumber))),
              pageNumber: Math.max(1, Math.min(604, Math.round(nextItem.pageNumber))),
              arabicSnippet: nextItem.arabicSnippet.slice(0, 1000),
              translationSnippet: nextItem.translationSnippet.slice(0, 1000),
              note: nextItem.note.slice(0, 500),
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            console.warn('Bookmark create sync failed:', err);
          }
        }
        showToast(`Signet ajouté (${item.surahName} ${item.surahNumber}:${item.ayahNumber}).`);
      }
    },
    [bookmarks, showToast],
  );

  const updateBookmarkNote = useCallback(async (id: string, note: string) => {
    const clean = note.slice(0, 500);
    setBookmarks((prev) => {
      const next = prev.map((b) => (b.id === id ? { ...b, note: clean } : b));
      saveLocalBookmarks(next);
      return next;
    });
    if (auth.currentUser && auth.currentUser.emailVerified) {
      const existing = bookmarks.find((b) => b.id === id);
      if (existing) {
        try {
          await setDoc(
            doc(db, 'users', auth.currentUser.uid, 'bookmarks', id),
            { note: clean },
            { merge: true },
          );
        } catch (err) {
          console.warn('Bookmark note sync failed:', err);
        }
      }
    }
  }, [bookmarks]);

  const recordReadingProgress = useCallback(
    (entry: Omit<QuranReadingHistoryItem, 'id' | 'updatedAt'>) => {
      const id = sanitizeDocId(`read_${entry.editionId}_${entry.surahNumber}_${entry.pageNumber}`);
      const nowIso = new Date().toISOString();
      const item: QuranReadingHistoryItem = {
        ...entry,
        id,
        updatedAt: nowIso,
      };
      setReadingHistory((prev) => {
        const next = [item, ...prev.filter((h) => h.id !== id)].slice(0, 80);
        saveLocalReadingHistory(next);
        return next;
      });
      setLibraryPrefs((prev) => {
        const pagesRead = mergePagesRead(prev.pagesRead, entry.pageNumber);
        const next: QuranLibraryPrefs = {
          ...prev,
          lastEditionId: entry.editionId,
          lastSurahNumber: entry.surahNumber,
          lastAyahNumber: entry.ayahNumber,
          lastPageNumber: entry.pageNumber,
          pagesRead,
        };
        saveLocalLibraryPrefs(next);
        syncLibraryPrefsToCloud(next);
        return next;
      });
      markLastRead(entry.surahNumber, entry.surahName, entry.ayahNumber);

      if (auth.currentUser && auth.currentUser.emailVerified) {
        const uid = auth.currentUser.uid;
        void setDoc(doc(db, 'users', uid, 'reading_history', id), {
          userId: uid,
          editionId: entry.editionId.slice(0, 80),
          editionTitle: entry.editionTitle.slice(0, 160),
          calligraphy: entry.calligraphy,
          viewMode: entry.viewMode,
          surahNumber: Math.max(1, Math.min(114, Math.round(entry.surahNumber))),
          surahName: entry.surahName.slice(0, 120),
          ayahNumber: Math.max(1, Math.min(286, Math.round(entry.ayahNumber))),
          pageNumber: Math.max(1, Math.min(604, Math.round(entry.pageNumber))),
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('Reading history sync failed:', err));
      }
    },
    [markLastRead, syncLibraryPrefsToCloud],
  );

  const offlineEditionsTotalBytes = useMemo(
    () => offlineEditions.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [offlineEditions],
  );

  const removeOfflineEdition = useCallback(
    async (key: string) => {
      await deleteOfflineEdition(key);
      await refreshOfflineEditions();
      showToast('Édition hors ligne supprimée.');
    },
    [refreshOfflineEditions, showToast],
  );

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        selectedSurahNumber,
        setSelectedSurahNumber,
        selectedReciterId,
        setSelectedReciterId,
        autoOpenSurah,
        clearAutoOpenSurah,
        libraryOpenRequest,
        clearLibraryOpenRequest,
        prefs,
        updatePrefs,
        toggleTheme,
        user,
        authReady,
        isAdmin,
        authBusy,
        signIn,
        signOut,
        courses,
        stories,
        invocations,
        quizQuestions,
        cloudReciters,
        cloudRecordings,
        refreshEditorialContent: () => refreshEditorialContent(),
        reciters,
        recitersLoading,
        recitersError,
        recitersFromCache,
        loadRecitersCatalog,
        surahCatalog,
        favorites,
        isFavorited,
        toggleFavorite,
        quizResults,
        recordQuizResult,
        cachedSurahNumbers,
        refreshCachedSurahs,
        offlineAudioList,
        offlineAudioTotalBytes,
        refreshOfflineAudio,
        isSurahAudioOffline,
        downloadSurahAudio,
        removeOfflineAudio,
        playOfflineAudio,
        lastRead,
        markLastRead,
        listeningHistory,
        playbackResume,
        resumeLastPlayback,
        audio,
        currentTrack,
        currentSurahTrack,
        playAyahQueue,
        playSurahQueue,
        togglePlayPause,
        playNextAyah,
        playPrevAyah,
        seekAudio,
        stopAudio,
        setRepeatAyah,
        setPlaybackRate,
        setVolume,
        libraryPrefs,
        updateLibraryPrefs,
        bookmarks,
        toggleBookmark,
        updateBookmarkNote,
        isBookmarked,
        readingHistory,
        recordReadingProgress,
        offlineEditions,
        offlineEditionsTotalBytes,
        refreshOfflineEditions,
        removeOfflineEdition,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
