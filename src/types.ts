export type AppRoute =
  | 'home'
  | 'quran'
  | 'library'
  | 'reciters'
  | 'prayer'
  | 'qibla'
  | 'compass'
  | 'invocations'
  | 'guides'
  | 'courses'
  | 'stories'
  | 'quiz'
  | 'favorites'
  | 'downloads'
  | 'updates'
  | 'memorization'
  | 'tasbeeh'
  | 'admin';

export interface SurahSummary {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: 'Meccan' | 'Medinan' | string;
}

export interface AyahItem {
  number: number; // global ayah number (1..6236)
  numberInSurah: number;
  arabic: string;
  french: string;
  transliteration?: string;
  juz: number;
  page: number;
  surahNumber: number;
  surahName: string;
  surahFrenchName: string;
}

export interface CachedSurah {
  number: number;
  name: string;
  englishName: string;
  revelationType: string;
  numberOfAyahs: number;
  ayahs: AyahItem[];
  savedAt: string;
  ownerId?: string;
}

export interface ReciterOption {
  id: string;
  name: string;
  style: string;
  bitrate: number;
}

export type ReciterEra = 'ancien' | 'moderne' | 'non_precise';
export type RecitationStyle = 'Murattal' | 'Mujawwad' | 'Muallim' | 'Non précisé';

export interface RiwayaInfo {
  id: number;
  slug: string;
  riwayaName: string; // Transmitter (Riwaya) — e.g. Hafs, Warsh, Qalun
  qiraaReader: string; // Canonical Reader (Qira'a / Imam) — e.g. Asim, Nafi, Abi Amr
  shortLabel: string;
  regionNote: string; // Verified historical/geographical prevalence
  description: string;
}

export interface ReciterMushaf {
  id: string;
  label: string;
  rewayaId: number;
  riwayaLabel: string;
  qiraaReader: string;
  style: RecitationStyle;
  server: string; // Base HTTPS URL ending with '/' for full-surah MP3 (001.mp3..114.mp3), or direct URL for single-surah custom recording
  directSurahUrls?: Record<number, string>;
  surahNumbers: number[]; // Exact available surahs (1..114)
  surahTotal: number;
  isComplete: boolean;
  sourceName: string;
  licenseNote: string;
  isCloud?: boolean;
}

export interface ReciterProfile {
  id: string; // e.g. 'mp3q_54' or 'cloud_xxx'
  numericId?: number;
  name: string;
  englishName?: string;
  aliases: string[];
  verifiedCountry?: string; // Undefined unless verified — never fabricated
  era: ReciterEra;
  biography?: string; // Undefined unless strictly verified — never fabricated
  photoUrl?: string; // Undefined unless authorized & verified
  ayahReciterId?: string; // Al-Quran Cloud verse-by-verse ID if mapped
  mushafs: ReciterMushaf[];
  totalMaxSurahs: number;
  sourceName: string;
  licenseNote: string;
  featuredRank?: number;
  status?: ContentStatus;
  isCloud?: boolean;
}

export interface CloudReciterDoc {
  id: string;
  name: string;
  country?: string;
  era: ReciterEra;
  biography?: string;
  photoUrl?: string;
  ayahReciterId?: string;
  sourceName: string;
  licenseNote: string;
  status: ContentStatus;
  authorUid?: string;
  isCloud?: boolean;
}

export interface CloudRecordingDoc {
  id: string;
  reciterId: string;
  title: string;
  rewayaId: number;
  style: RecitationStyle;
  serverOrUrl: string;
  surahNumbers: number[];
  sourceName: string;
  licenseNote: string;
  status: ContentStatus;
  authorUid?: string;
  isCloud?: boolean;
}

export interface SurahAudioTrack {
  reciterId: string;
  reciterName: string;
  mushafId: string;
  mushafLabel: string;
  riwayaLabel: string;
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  url: string;
  offlineKey: string;
  isOfflineBlob?: boolean;
  sourceName: string;
  licenseNote: string;
}

export interface OfflineAudioMeta {
  key: string; // `${mushafId}_${surahNumber}`
  reciterId: string;
  reciterName: string;
  mushafId: string;
  mushafLabel: string;
  riwayaLabel: string;
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  sizeBytes: number;
  mimeType: string;
  sourceName: string;
  licenseNote: string;
  sourceUrl: string;
  downloadedAt: string;
  ownerId?: string;
}

export interface ListeningHistoryItem {
  id: string;
  mode: 'ayah' | 'surah';
  reciterId: string;
  reciterName: string;
  mushafId?: string;
  riwayaLabel?: string;
  surahNumber: number;
  surahName: string;
  ayahNumber?: number;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
}

export interface PlaybackResumeState {
  mode: 'ayah' | 'surah';
  reciterId: string;
  reciterName: string;
  mushafId?: string;
  mushafLabel?: string;
  riwayaLabel?: string;
  surahNumber: number;
  surahName: string;
  surahArabicName?: string;
  ayahNumber?: number;
  audioUrl?: string;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
}

export interface PrayerTimingsMap {
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

export interface PrayerDayData {
  timings: PrayerTimingsMap;
  readableDate: string;
  hijriDate: string;
  hijriWeekday: string;
  timezone: string;
  methodName: string;
}

export type CourseCategory = 'Aqida' | 'Coran' | 'Fiqh' | 'Sira' | 'Éthique';
export type CourseLevel = 'Débutant' | 'Intermédiaire' | 'Approfondi';
export type ContentStatus = 'draft' | 'published';

export interface CourseItem {
  id: string;
  title: string;
  category: CourseCategory;
  level: CourseLevel;
  duration: string;
  summary: string;
  body: string;
  sourceRef: string;
  status: ContentStatus;
  authorUid?: string;
  isCloud?: boolean;
}

export type StoryCategory = 'Prophètes' | 'Compagnons' | 'Histoire';

export interface StoryItem {
  id: string;
  title: string;
  category: StoryCategory;
  readTime: string;
  summary: string;
  body: string;
  lesson: string;
  sourceRef: string;
  status: ContentStatus;
  authorUid?: string;
  isCloud?: boolean;
}

export type InvocationCategory =
  | 'Matin'
  | 'Soir'
  | 'Prière'
  | 'Quotidien'
  | 'Voyage'
  | 'Protection'
  | 'Sommeil'
  | 'Réveil'
  | 'Repas'
  | 'Difficultés';

export interface InvocationItem {
  id: string;
  title: string;
  category: InvocationCategory;
  kind?: 'invocation' | 'doua';
  quranRef?: string;
  arabic: string;
  transliteration: string;
  french: string;
  meaning?: string;
  sourceRef: string;
  recommendedCount: number;
  status: ContentStatus;
  authorUid?: string;
  isCloud?: boolean;
}

export interface OfflineInvocationAudioMeta {
  key: string; // `${invocationId}__${reciterId}`
  invocationId: string;
  invocationTitle: string;
  reciterId: string;
  reciterName: string;
  sourceName: string;
  segmentCount: number;
  sizeBytes: number;
  mimeType: string;
  downloadedAt: string;
  ownerId?: string;
}

export interface InvocationAudioPrefs {
  preferredReciterId: string;
  volume: number; // 0..1
  playbackRate: number;
  autoPlay: boolean;
  repeatOne: boolean;
}

export type QuizCategory = 'Coran' | 'Piliers' | 'Prophètes' | 'Sira';
export type QuizDifficulty = 'Facile' | 'Moyen' | 'Avancé';

export interface QuizQuestionItem {
  id: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceRef: string;
  status: ContentStatus;
  authorUid?: string;
  isCloud?: boolean;
}

export type FavoriteKind = 'ayah' | 'invocation' | 'course' | 'story' | 'reciter' | 'surah' | 'edition';

export interface FavoriteItem {
  id: string;
  kind: FavoriteKind;
  targetId: string;
  title: string;
  subtitle: string;
  arabic: string;
  excerpt: string;
  createdAt: string;
}

export interface QuizResultItem {
  id: string;
  category: string;
  score: number;
  total: number;
  createdAt: string;
}

export interface UserPrefs {
  reciterId: string;
  prayerMethod: number;
  asrSchool: 0 | 1;
  theme: 'light' | 'dark';
  arabicFontSize: number;
  cityLabel: string;
  latitude: number;
  longitude: number;
}

// ---- Bibliothèque de Corans (Éditions, Calligraphies, Personnalisation, Signets) ----
export type QuranCalligraphyId =
  | 'uthmani_medina'
  | 'uthmani'
  | 'indopak'
  | 'simple_imlaei'
  | 'tajweed_color';

export type QuranCollectionId =
  | 'all'
  | 'arabic_only'
  | 'french'
  | 'multilingual'
  | 'tafsir'
  | 'tajweed'
  | 'transliteration'
  | 'explanations'
  | 'side_by_side';

export type QuranReadingFormat = 'small' | 'medium' | 'large' | 'fullscreen';
export type QuranViewMode = 'surah' | 'page';
export type QuranArabicFontId = 'amiri' | 'scheherazade' | 'noto_naskh';
export type QuranReaderSurfaceId = 'theme' | 'ivory' | 'parchment' | 'sepia' | 'emerald' | 'obsidian';

export interface QuranEditionDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  origin: string;
  sourceName: string;
  sourceUrl: string;
  licenseNote: string;
  digitalAvailability: 'complete_online_offline' | 'complete_online';
  coverKey: 'medina' | 'uthmani' | 'indopak' | 'tajweed' | 'tafsir' | 'bilingual' | 'simple';
  defaultCalligraphy: QuranCalligraphyId;
  defaultPrimaryTranslation: string; // e.g. 'fr.hamidullah' or 'none'
  defaultSecondaryTranslation: string; // e.g. 'en.sahih' or 'none'
  defaultTafsir: string; // e.g. 'ar.muyassar' or 'none'
  defaultShowTranslit: boolean;
  defaultShowWordByWord: boolean;
  defaultSideBySide: boolean;
  defaultViewMode: QuranViewMode;
  collections: QuranCollectionId[];
  previewSurah: number;
  previewAyah: number;
}

export interface QuranCalligraphyOption {
  id: QuranCalligraphyId;
  label: string;
  shortLabel: string;
  description: string;
  sourceNote: string;
  fontFamily: QuranArabicFontId;
  apiEdition: string; // Al-Quran Cloud edition id
  preserveExactRasm: boolean;
}

export interface QuranTranslationOption {
  id: string; // Al-Quran Cloud ID or 'qcom:31' / 'qcom:136' / 'qcom:779'
  label: string;
  language: string;
  languageLabel: string;
  translator: string;
  provider: 'alquran_cloud' | 'quran_com';
  qcomId?: number;
  sourceName: string;
}

export interface QuranTafsirOption {
  id: string;
  label: string;
  language: string;
  languageLabel: string;
  author: string;
  provider: 'alquran_cloud' | 'quran_com';
  qcomId?: number;
  sourceName: string;
}

export interface QuranLibraryPrefs {
  selectedEditionId: string;
  calligraphy: QuranCalligraphyId;
  format: QuranReadingFormat;
  viewMode: QuranViewMode;
  arabicFont: QuranArabicFontId;
  arabicFontSize: number;
  translationFontSize: number;
  lineHeight: number;
  surface: QuranReaderSurfaceId;
  textColorMode: 'auto' | 'ink' | 'emerald' | 'ivory' | 'sepia';
  primaryTranslation: string;
  secondaryTranslation: string;
  sideBySide: boolean;
  showTransliteration: boolean;
  showWordByWord: boolean;
  tafsirId: string;
  lastEditionId: string;
  lastSurahNumber: number;
  lastAyahNumber: number;
  lastPageNumber: number;
  pagesRead: number[];
}

export interface QuranBookmarkItem {
  id: string;
  editionId: string;
  editionTitle: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  pageNumber: number;
  arabicSnippet: string;
  translationSnippet: string;
  note: string;
  createdAt: string;
}

export interface QuranReadingHistoryItem {
  id: string;
  editionId: string;
  editionTitle: string;
  calligraphy: QuranCalligraphyId;
  viewMode: QuranViewMode;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  pageNumber: number;
  updatedAt: string;
}

export interface LibraryVerseItem {
  globalNumber: number;
  surahNumber: number;
  surahArabicName: string;
  surahFrenchName: string;
  numberInSurah: number;
  page: number;
  juz: number;
  hizbQuarter?: number;
  arabic: string;
  tajweedRaw?: string;
  primaryTranslation?: string;
  secondaryTranslation?: string;
  transliteration?: string;
  wordByWordRaw?: string;
  tafsirText?: string;
}

export interface OfflineEditionMeta {
  key: string; // `${editionId}_${calligraphy}_${surahNumber}`
  editionId: string;
  editionTitle: string;
  calligraphy: QuranCalligraphyId;
  surahNumber: number;
  surahName: string;
  ayahCount: number;
  primaryTranslation: string;
  sourceName: string;
  sizeBytes: number;
  savedAt: string;
  ownerId?: string;
}

export interface QuranSearchResult {
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  numberInSurah: number;
  text: string;
  editionLabel: string;
}

// ---- Rubrique Téléchargements (unifiée & isolée par utilisateur) ----
export type DownloadTabId =
  | 'all'
  | 'audio'
  | 'quran'
  | 'surahs'
  | 'translations'
  | 'invocations';

export type DownloadItemKind =
  | 'audio_surah'
  | 'audio_reciter'
  | 'audio_invocation'
  | 'quran_edition'
  | 'surah_text'
  | 'translation_fr'
  | 'other_offline';

export type DownloadTaskStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface UnifiedDownloadItem {
  id: string;
  ownerId: string;
  kind: DownloadItemKind;
  tab: Exclude<DownloadTabId, 'all'>;
  title: string;
  subtitle: string;
  reciterName?: string;
  sourceName: string;
  licenseNote?: string;
  sizeBytes: number;
  downloadedAt: string;
  offlineKey: string;
  surahNumber?: number;
  editionId?: string;
  invocationId?: string;
  reciterId?: string;
  hasFrenchTranslation?: boolean;
  isOfflineReady: boolean;
}

export interface ActiveDownloadTask {
  id: string;
  ownerId: string;
  kind: DownloadItemKind;
  tab: Exclude<DownloadTabId, 'all'>;
  title: string;
  subtitle: string;
  reciterName?: string;
  sourceUrl?: string;
  sourceName: string;
  licenseNote?: string;
  status: DownloadTaskStatus;
  loadedBytes: number;
  totalBytes: number | null;
  percent: number;
  supportsResume: boolean;
  error?: string;
  updatedAt: number;
}

// ---- Système de gestion des mises à jour ----
export type ReleaseDistributionMode = 'web_pwa' | 'android_play' | 'android_apk' | 'hybrid';
export type ReleaseStatus = 'published' | 'disabled';

export interface AppReleaseDoc {
  id: string;
  version: string;
  title: string;
  releaseNotes: string;
  addedFeatures: string[];
  improvements: string[];
  fixes: string[];
  removedFeatures: string[];
  isMandatory: boolean;
  minSupportedVersion: string;
  downloadUrl: string;
  playStoreUrl: string;
  sha256Checksum: string;
  distributionMode: ReleaseDistributionMode;
  status: ReleaseStatus;
  publishedAt: string;
  authorUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ServerVersionInfo {
  version: string;
  buildId: string | null;
  builtAt: string | null;
  environment: 'production' | 'development';
  checkedAt: string;
}

export type UpdatePlatformKind =
  | 'pwa_standalone'
  | 'android_browser'
  | 'ios_browser'
  | 'desktop_web';

export type InstallChannel = 'google_play' | 'direct_apk' | 'web_pwa';
export type InstallChannelOverride = 'auto' | InstallChannel;
export type InstallChannelSource =
  | 'native_bridge'
  | 'play_referrer'
  | 'user_override'
  | 'web_default';

export interface MoibakoNativeBridge {
  getInstallChannel?: () => 'google_play' | 'direct_apk' | 'unknown';
  getInstalledAppVersion?: () => string;
  getAndroidApiLevel?: () => number;
  checkPlayInAppUpdate?: () => Promise<{
    available: boolean;
    immediateAllowed: boolean;
    flexibleAllowed: boolean;
    availableVersionCode?: number;
  }>;
  startPlayInAppUpdate?: (mode: 'immediate' | 'flexible') => Promise<{
    started: boolean;
    confirmedInstalled: boolean;
    message?: string;
  }>;
  downloadAndInstallApk?: (opts: {
    url: string;
    version: string;
    sha256?: string;
  }) => Promise<{
    started: boolean;
    confirmedInstalled: boolean;
    message?: string;
  }>;
}

export interface ChannelResolution {
  detectedChannel: InstallChannel;
  effectiveChannel: InstallChannel;
  override: InstallChannelOverride;
  source: InstallChannelSource;
  nativeBridgeAvailable: boolean;
  playInAppUpdateAvailable: boolean;
  nativeApkInstallerAvailable: boolean;
  installedVersion: string;
  androidApiLevel: number | null;
}

export interface PendingUpdateRecord {
  targetVersion: string;
  targetBuildId: string | null;
  initialVersion: string;
  initialBuildId: string | null;
  channel: InstallChannel;
  startedAt: string;
  status: 'awaiting_confirmation';
}

export interface ConfirmedUpdateNotice {
  version: string;
  channel: InstallChannel;
  confirmedAt: string;
}

export interface UpdateActionResult {
  action:
    | 'sw_reloaded'
    | 'page_reloaded'
    | 'play_in_app_started'
    | 'play_store_opened'
    | 'native_apk_started'
    | 'apk_download_started'
    | 'confirmed_installed'
    | 'unavailable';
  channel: InstallChannel;
  message: string;
}

export interface UpdateEvaluation {
  hasUpdate: boolean;
  isMandatory: boolean;
  canDismiss: boolean;
  reason: 'none' | 'firestore_release' | 'server_build' | 'sw_waiting';
  currentVersion: string;
  targetVersion: string;
  latestRelease: AppReleaseDoc | null;
  swUpdateReady: boolean;
  serverNewBuildAvailable: boolean;
}

// ---- F1/F6 Modes d'affichage des traductions ----
export type QuranDisplayMode = 'stacked' | 'side_by_side' | 'arabic_only' | 'translation_only';

// ---- F2 Notifications locales de prière ----
export type PrayerReminderKey = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export interface PrayerNotificationPrefs {
  enabled: boolean;
  minutesBefore: 0 | 5 | 10 | 15 | 30;
  prayers: Record<PrayerReminderKey, boolean>;
}

// ---- F4 Mémorisation du Coran ----
export type MemorizationStatus = 'not_started' | 'learning' | 'review' | 'learned';

export interface MemorizationProgressItem {
  id: string; // `${surahNumber}_${startAyah}_${endAyah}`
  surahNumber: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  status: MemorizationStatus;
  repetitions: number;
  goalReps: number;
  nextReviewDate: string; // YYYY-MM-DD
  note: string;
  updatedAt: string;
}

// ---- F7 Compteur de Tasbeeh ----
export interface TasbeehCounterItem {
  id: string;
  label: string;
  arabic: string;
  transliteration: string;
  meaning: string;
  targetCount: number;
  currentCount: number;
  totalLifetime: number;
  isCustom: boolean;
  updatedAt: string;
}

export interface TasbeehSessionItem {
  id: string;
  counterId: string;
  label: string;
  count: number;
  targetCount: number;
  completedAt: string;
}

