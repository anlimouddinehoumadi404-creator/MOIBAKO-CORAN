import React, { useEffect, useRef, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ShieldCheck, Trash2, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import type {
  CourseCategory,
  CourseLevel,
  InvocationCategory,
  QuizCategory,
  QuizDifficulty,
  RecitationStyle,
  ReciterEra,
  StoryCategory,
} from '../types';
import { useApp } from '../context/AppContext';
import { auth, db } from '../lib/firebase';
import { logSecurityEvent } from '../lib/securityAuditApi';
import { RIWAYAT_CATALOG } from '../data/riwayatData';
import { probeAudioUrl } from '../lib/recitersApi';
import { AdminUpdatesPanel } from '../components/AdminUpdatesPanel';
import { AdminSecurityDashboard } from '../components/AdminSecurityDashboard';
import {
  formatBytes,
  getMissingSurahs,
  normalizeText,
  parseSurahList,
  validateReciterDraft,
  validateRecordingDraft,
} from '../utils/reciterUtils';
import {
  sanitizeDocId,
  validateCourseDraft,
  validateInvocationDraft,
  validateQuizDraft,
  validateStoryDraft,
} from '../utils/quizEngine';

type AdminTab = 'courses' | 'stories' | 'invocations' | 'quiz' | 'reciters' | 'updates' | 'security';

export const AdminPage: React.FC = () => {
  const {
    user,
    isAdmin,
    signIn,
    courses,
    stories,
    invocations,
    quizQuestions,
    reciters,
    cloudReciters,
    cloudRecordings,
    loadRecitersCatalog,
    refreshEditorialContent,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('courses');
  const [busy, setBusy] = useState(false);

  // Course form
  const [courseTitle, setCourseTitle] = useState('');
  const [courseCategory, setCourseCategory] = useState<CourseCategory>('Coran');
  const [courseLevel, setCourseLevel] = useState<CourseLevel>('Débutant');
  const [courseDuration, setCourseDuration] = useState('10 min');
  const [courseSummary, setCourseSummary] = useState('');
  const [courseBody, setCourseBody] = useState('');
  const [courseSource, setCourseSource] = useState('');

  // Story form
  const [storyTitle, setStoryTitle] = useState('');
  const [storyCategory, setStoryCategory] = useState<StoryCategory>('Prophètes');
  const [storyReadTime, setStoryReadTime] = useState('5 min');
  const [storySummary, setStorySummary] = useState('');
  const [storyBody, setStoryBody] = useState('');
  const [storyLesson, setStoryLesson] = useState('');
  const [storySource, setStorySource] = useState('');

  // Invocation form
  const [invTitle, setInvTitle] = useState('');
  const [invCategory, setInvCategory] = useState<InvocationCategory>('Matin');
  const [invArabic, setInvArabic] = useState('');
  const [invTranslit, setInvTranslit] = useState('');
  const [invFrench, setInvFrench] = useState('');
  const [invSource, setInvSource] = useState('');
  const [invCount, setInvCount] = useState(1);

  // Quiz form
  const [qCategory, setQCategory] = useState<QuizCategory>('Coran');
  const [qDifficulty, setQDifficulty] = useState<QuizDifficulty>('Facile');
  const [qText, setQText] = useState('');
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qSource, setQSource] = useState('');

  // Reciter form (dynamic Firestore admin management)
  const [recName, setRecName] = useState('');
  const [recCountry, setRecCountry] = useState('');
  const [recEra, setRecEra] = useState<ReciterEra>('non_precise');
  const [recBio, setRecBio] = useState('');
  const [recPhotoUrl, setRecPhotoUrl] = useState('');
  const [recAyahId, setRecAyahId] = useState('');
  const [recSource, setRecSource] = useState('');
  const [recLicense, setRecLicense] = useState('Usage personnel et éducatif avec attribution de la source.');

  // Recording form
  const [recdReciterId, setRecdReciterId] = useState('');
  const [recdTitle, setRecdTitle] = useState('');
  const [recdRewayaId, setRecdRewayaId] = useState(1);
  const [recdStyle, setRecdStyle] = useState<RecitationStyle>('Murattal');
  const [recdUrl, setRecdUrl] = useState('');
  const [recdSurahsText, setRecdSurahsText] = useState('1,2,3');
  const [recdSource, setRecdSource] = useState('');
  const [recdLicense, setRecdLicense] = useState('Usage personnel et éducatif avec attribution de la source.');
  const [probeBusy, setProbeBusy] = useState(false);
  const [probeStatus, setProbeStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const deniedLoggedRef = useRef(false);

  useEffect(() => {
    if (user && !isAdmin && !deniedLoggedRef.current) {
      deniedLoggedRef.current = true;
      void logSecurityEvent({
        eventType: 'access_denied',
        severity: 'warning',
        target: 'route:/admin',
        detail: !user.emailVerified
          ? 'Tentative d’accès administrateur avec adresse e-mail non vérifiée.'
          : 'Tentative d’accès administrateur sans privilège vérifié.',
      });
    }
  }, [user, isAdmin]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <ShieldCheck className="w-10 h-10 text-[var(--accent-gold)] mx-auto" />
        <h1 className="font-display text-4xl font-semibold">Espace administrateur</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Connectez-vous avec votre compte Google administrateur vérifié pour gérer les contenus publiés.
        </p>
        <button
          type="button"
          onClick={() => void signIn()}
          className="px-6 py-3 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer"
        >
          Se connecter avec Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-4xl font-semibold">Accès restreint</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {!user.emailVerified
            ? `L’adresse ${user.email} n’est pas encore vérifiée. Vérifiez votre compte Google puis reconnectez-vous.`
            : `Le compte ${user.email} ne dispose pas des privilèges administrateur vérifiés.`}
        </p>
      </div>
    );
  }

  const uid = auth.currentUser?.uid ?? user.uid;

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const errMsg = validateCourseDraft({
      title: courseTitle,
      duration: courseDuration,
      summary: courseSummary,
      body: courseBody,
      sourceRef: courseSource,
    });
    if (errMsg) {
      showToast(errMsg);
      return;
    }
    setBusy(true);
    const id = sanitizeDocId(`course_${Date.now()}`);
    try {
      await setDoc(doc(db, 'courses', id), {
        title: courseTitle.trim().slice(0, 160),
        category: courseCategory,
        level: courseLevel,
        duration: courseDuration.trim().slice(0, 40),
        summary: courseSummary.trim().slice(0, 600),
        body: courseBody.trim().slice(0, 12000),
        sourceRef: courseSource.trim().slice(0, 300),
        status: 'published',
        authorUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCourseTitle(''); setCourseSummary(''); setCourseBody(''); setCourseSource('');
      await refreshEditorialContent();
      void logSecurityEvent({
        eventType: 'admin_create',
        severity: 'info',
        target: `courses/${id}`,
        detail: `Publication du cours : ${courseTitle.trim().slice(0, 120)}`,
        isAdminActor: true,
      });
      showToast('Cours publié dans Firestore.');
    } catch (err) {
      console.error('Create course failed:', err);
      showToast('Échec de la publication du cours (vérifiez vos droits et les champs).');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    const errMsg = validateStoryDraft({
      title: storyTitle,
      readTime: storyReadTime,
      summary: storySummary,
      body: storyBody,
      lesson: storyLesson,
      sourceRef: storySource,
    });
    if (errMsg) {
      showToast(errMsg);
      return;
    }
    setBusy(true);
    const id = sanitizeDocId(`story_${Date.now()}`);
    try {
      await setDoc(doc(db, 'stories', id), {
        title: storyTitle.trim().slice(0, 160),
        category: storyCategory,
        readTime: storyReadTime.trim().slice(0, 40),
        summary: storySummary.trim().slice(0, 600),
        body: storyBody.trim().slice(0, 15000),
        lesson: storyLesson.trim().slice(0, 600),
        sourceRef: storySource.trim().slice(0, 300),
        status: 'published',
        authorUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStoryTitle(''); setStorySummary(''); setStoryBody(''); setStoryLesson(''); setStorySource('');
      await refreshEditorialContent();
      void logSecurityEvent({
        eventType: 'admin_create',
        severity: 'info',
        target: `stories/${id}`,
        detail: `Publication de l’histoire : ${storyTitle.trim().slice(0, 120)}`,
        isAdminActor: true,
      });
      showToast('Histoire publiée dans Firestore.');
    } catch (err) {
      console.error('Create story failed:', err);
      showToast("Échec de la publication de l'histoire (vérifiez vos droits et les champs).");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const errMsg = validateInvocationDraft({
      title: invTitle,
      arabic: invArabic,
      transliteration: invTranslit,
      french: invFrench,
      sourceRef: invSource,
    });
    if (errMsg) {
      showToast(errMsg);
      return;
    }
    setBusy(true);
    const id = sanitizeDocId(`inv_${Date.now()}`);
    try {
      await setDoc(doc(db, 'invocations', id), {
        title: invTitle.trim().slice(0, 160),
        category: invCategory,
        arabic: invArabic.trim().slice(0, 2000),
        transliteration: invTranslit.trim().slice(0, 2000),
        french: invFrench.trim().slice(0, 2000),
        sourceRef: invSource.trim().slice(0, 300),
        recommendedCount: Math.max(1, Math.min(100, Number(invCount) || 1)),
        status: 'published',
        authorUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInvTitle(''); setInvArabic(''); setInvTranslit(''); setInvFrench(''); setInvSource(''); setInvCount(1);
      await refreshEditorialContent();
      void logSecurityEvent({
        eventType: 'admin_create',
        severity: 'info',
        target: `invocations/${id}`,
        detail: `Publication de l’invocation : ${invTitle.trim().slice(0, 120)}`,
        isAdminActor: true,
      });
      showToast('Invocation publiée dans Firestore.');
    } catch (err) {
      console.error('Create invocation failed:', err);
      showToast("Échec de la publication de l'invocation (vérifiez vos droits et les champs).");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [qOpt0, qOpt1, qOpt2, qOpt3].map((o) => o.trim()).filter(Boolean);
    const validationErr = validateQuizDraft({
      question: qText,
      options,
      correctIndex: qCorrect,
      explanation: qExplanation,
      sourceRef: qSource,
    });
    if (validationErr) {
      showToast(validationErr);
      return;
    }
    setBusy(true);
    const id = sanitizeDocId(`quiz_${Date.now()}`);
    try {
      await setDoc(doc(db, 'quiz_questions', id), {
        category: qCategory,
        difficulty: qDifficulty,
        question: qText.trim().slice(0, 500),
        options,
        correctIndex: qCorrect,
        explanation: qExplanation.trim().slice(0, 1000),
        sourceRef: qSource.trim().slice(0, 300),
        status: 'published',
        authorUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setQText(''); setQOpt0(''); setQOpt1(''); setQOpt2(''); setQOpt3(''); setQExplanation(''); setQSource(''); setQCorrect(0);
      await refreshEditorialContent();
      void logSecurityEvent({
        eventType: 'admin_create',
        severity: 'info',
        target: `quiz_questions/${id}`,
        detail: `Publication d’une question de quiz (${qCategory}).`,
        isAdminActor: true,
      });
      showToast('Question ajoutée dans Firestore.');
    } catch (err) {
      console.error('Create quiz failed:', err);
      showToast('Échec de la publication de la question (vérifiez vos droits et les champs).');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReciter = async (e: React.FormEvent) => {
    e.preventDefault();
    const errMsg = validateReciterDraft({
      name: recName,
      country: recCountry,
      biography: recBio,
      photoUrl: recPhotoUrl,
      sourceName: recSource,
      licenseNote: recLicense,
    });
    if (errMsg) {
      showToast(errMsg);
      return;
    }
    const norm = normalizeText(recName);
    const duplicate = reciters.find((r) => normalizeText(r.name) === norm);
    if (duplicate) {
      showToast(`Doublon détecté : « ${duplicate.name} » existe déjà (${duplicate.id}).`);
      return;
    }
    setBusy(true);
    const id = sanitizeDocId(`rec_${norm.replace(/\s+/g, '_').slice(0, 40)}_${Date.now().toString().slice(-4)}`);
    try {
      await setDoc(doc(db, 'reciters', id), {
        name: recName.trim().slice(0, 160),
        country: recCountry.trim().slice(0, 80),
        era: recEra,
        biography: recBio.trim().slice(0, 3000),
        photoUrl: recPhotoUrl.trim().slice(0, 500),
        ayahReciterId: recAyahId.trim().slice(0, 80),
        sourceName: recSource.trim().slice(0, 200),
        licenseNote: recLicense.trim().slice(0, 400),
        status: 'published',
        authorUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRecName(''); setRecCountry(''); setRecBio(''); setRecPhotoUrl(''); setRecAyahId(''); setRecSource('');
      await refreshEditorialContent();
      void logSecurityEvent({
        eventType: 'admin_create',
        severity: 'info',
        target: `reciters/${id}`,
        detail: `Ajout du récitateur : ${recName.trim().slice(0, 120)}`,
        isAdminActor: true,
      });
      showToast('Récitateur ajouté dans Firestore.');
    } catch (err) {
      console.error('Create reciter failed:', err);
      showToast('Échec de l’ajout du récitateur (vérifiez vos droits et les champs).');
    } finally {
      setBusy(false);
    }
  };

  const handleProbeUrl = async () => {
    const surahNums = parseSurahList(recdSurahsText);
    const first = surahNums[0] ?? 1;
    const raw = recdUrl.trim();
    const targetUrl = /\.mp3(\?.*)?$/i.test(raw)
      ? raw
      : `${raw.replace(/\/?$/, '/')}${String(first).padStart(3, '0')}.mp3`;
    setProbeBusy(true);
    setProbeStatus(null);
    try {
      const res = await probeAudioUrl(targetUrl);
      if (res.ok) {
        const extra = res.sizeBytes ? ` · ${formatBytes(res.sizeBytes)}` : res.durationSeconds ? ` · ${Math.round(res.durationSeconds)} s` : '';
        setProbeStatus({ ok: true, text: `Lien audio valide (${targetUrl})${extra}.` });
      } else {
        setProbeStatus({ ok: false, text: res.error ?? 'Lien audio inaccessible.' });
      }
    } finally {
      setProbeBusy(false);
    }
  };

  const handleCreateRecording = async (e: React.FormEvent) => {
    e.preventDefault();
    const surahNumbers =
      recdSurahsText.trim().toLowerCase() === 'all' || recdSurahsText.trim() === '1-114'
        ? Array.from({ length: 114 }, (_, i) => i + 1)
        : parseSurahList(recdSurahsText);
    const errMsg = validateRecordingDraft({
      reciterId: recdReciterId,
      title: recdTitle,
      serverOrUrl: recdUrl,
      surahNumbers,
      sourceName: recdSource,
      licenseNote: recdLicense,
    });
    if (errMsg) {
      showToast(errMsg);
      return;
    }
    setBusy(true);
    const id = sanitizeDocId(`recd_${Date.now()}`);
    try {
      await setDoc(doc(db, 'recordings', id), {
        reciterId: sanitizeDocId(recdReciterId.trim()),
        title: recdTitle.trim().slice(0, 160),
        rewayaId: Number(recdRewayaId) || 1,
        style: recdStyle,
        serverOrUrl: recdUrl.trim().slice(0, 500),
        surahNumbers,
        sourceName: recdSource.trim().slice(0, 200),
        licenseNote: recdLicense.trim().slice(0, 400),
        status: 'published',
        authorUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRecdTitle(''); setRecdUrl(''); setRecdSource(''); setProbeStatus(null);
      await refreshEditorialContent();
      void logSecurityEvent({
        eventType: 'admin_create',
        severity: 'info',
        target: `recordings/${id}`,
        detail: `Publication d’un enregistrement (${surahNumbers.length} sourates).`,
        isAdminActor: true,
      });
      showToast(`Enregistrement publié (${surahNumbers.length} sourates).`);
    } catch (err) {
      console.error('Create recording failed:', err);
      showToast('Échec de la publication de l’enregistrement (vérifiez vos droits et l’URL HTTPS).');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCloud = async (collectionName: string, id: string) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, collectionName, id));
      await refreshEditorialContent();
      void logSecurityEvent({
        eventType: 'admin_delete',
        severity: 'warning',
        target: `${collectionName}/${id}`,
        detail: `Suppression d’un élément dans ${collectionName}.`,
        isAdminActor: true,
      });
      showToast('Élément supprimé de Firestore.');
    } catch (err) {
      console.error('Delete failed:', collectionName, id, err);
      showToast('Suppression impossible (vérifiez vos droits administrateur).');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)]';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Administration vérifiée · {user.email}
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
          Espace administrateur
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Publiez des cours, histoires, invocations et questions de quiz vérifiés dans Firestore. Les contenus intégrés nativement restent protégés.
        </p>
      </header>

      <div className="inline-flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
        {[
          { id: 'courses' as const, label: `Cours (${courses.length})` },
          { id: 'stories' as const, label: `Histoires (${stories.length})` },
          { id: 'invocations' as const, label: `Invocations (${invocations.length})` },
          { id: 'quiz' as const, label: `Quiz (${quizQuestions.length})` },
          { id: 'reciters' as const, label: `Récitateurs & Audio (${cloudReciters.length + cloudRecordings.length})` },
          { id: 'updates' as const, label: 'Mises à jour' },
          { id: 'security' as const, label: 'Sécurité' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              if (t.id === 'reciters') void loadRecitersCatalog(false);
            }}
            className={`px-4 py-2 text-xs font-medium cursor-pointer ${
              tab === t.id
                ? 'bg-[var(--brand-emerald)] text-white'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'courses' && (
        <div className="space-y-8">
          <form onSubmit={(e) => void handleCreateCourse(e)} className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="font-display text-2xl font-semibold">Nouveau cours</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input className={inputCls} placeholder="Titre du cours" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} required />
              <select className={inputCls} value={courseCategory} onChange={(e) => setCourseCategory(e.target.value as CourseCategory)}>
                {['Aqida', 'Coran', 'Fiqh', 'Sira', 'Éthique'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className={inputCls} value={courseLevel} onChange={(e) => setCourseLevel(e.target.value as CourseLevel)}>
                {['Débutant', 'Intermédiaire', 'Approfondi'].map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className={inputCls} placeholder="Durée (ex. 12 min)" value={courseDuration} onChange={(e) => setCourseDuration(e.target.value)} required />
              <input className={inputCls} placeholder="Source religieuse exacte" value={courseSource} onChange={(e) => setCourseSource(e.target.value)} required />
            </div>
            <input className={inputCls} placeholder="Résumé concis (≥ 10 car.)" value={courseSummary} onChange={(e) => setCourseSummary(e.target.value)} required />
            <textarea className={inputCls} rows={5} placeholder="Texte complet de la leçon (≥ 20 car.)" value={courseBody} onChange={(e) => setCourseBody(e.target.value)} required />
            <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer disabled:opacity-50">
              Publier le cours
            </button>
          </form>

          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {courses.map((c) => (
              <div key={c.id} className="py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{c.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">{c.category} · {c.isCloud ? 'Firestore' : 'Base vérifiée'}</p>
                </div>
                {c.isCloud && (
                  <button type="button" onClick={() => void handleDeleteCloud('courses', c.id)} aria-label={`Supprimer ${c.title}`} className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'stories' && (
        <div className="space-y-8">
          <form onSubmit={(e) => void handleCreateStory(e)} className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="font-display text-2xl font-semibold">Nouvelle histoire</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input className={inputCls} placeholder="Titre du récit" value={storyTitle} onChange={(e) => setStoryTitle(e.target.value)} required />
              <select className={inputCls} value={storyCategory} onChange={(e) => setStoryCategory(e.target.value as StoryCategory)}>
                {['Prophètes', 'Compagnons', 'Histoire'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input className={inputCls} placeholder="Temps de lecture" value={storyReadTime} onChange={(e) => setStoryReadTime(e.target.value)} required />
            </div>
            <input className={inputCls} placeholder="Résumé (≥ 10 car.)" value={storySummary} onChange={(e) => setStorySummary(e.target.value)} required />
            <textarea className={inputCls} rows={5} placeholder="Récit sourcé (≥ 20 car.)" value={storyBody} onChange={(e) => setStoryBody(e.target.value)} required />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className={inputCls} placeholder="Leçon à retenir" value={storyLesson} onChange={(e) => setStoryLesson(e.target.value)} required />
              <input className={inputCls} placeholder="Source religieuse exacte" value={storySource} onChange={(e) => setStorySource(e.target.value)} required />
            </div>
            <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer disabled:opacity-50">
              Publier l’histoire
            </button>
          </form>

          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {stories.map((s) => (
              <div key={s.id} className="py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{s.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">{s.category} · {s.isCloud ? 'Firestore' : 'Base vérifiée'}</p>
                </div>
                {s.isCloud && (
                  <button type="button" onClick={() => void handleDeleteCloud('stories', s.id)} aria-label={`Supprimer ${s.title}`} className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'invocations' && (
        <div className="space-y-8">
          <form onSubmit={(e) => void handleCreateInvocation(e)} className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="font-display text-2xl font-semibold">Nouvelle invocation</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input className={inputCls} placeholder="Titre" value={invTitle} onChange={(e) => setInvTitle(e.target.value)} required />
              <select className={inputCls} value={invCategory} onChange={(e) => setInvCategory(e.target.value as InvocationCategory)}>
                {['Matin', 'Soir', 'Prière', 'Quotidien', 'Voyage', 'Protection', 'Sommeil', 'Réveil', 'Repas', 'Difficultés'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="number" min={1} max={100} className={inputCls} placeholder="Répétitions" value={invCount} onChange={(e) => setInvCount(Number(e.target.value))} required />
            </div>
            <textarea dir="rtl" className={`${inputCls} font-arabic text-xl`} rows={2} placeholder="النص العربي" value={invArabic} onChange={(e) => setInvArabic(e.target.value)} required />
            <input className={inputCls} placeholder="Translittération" value={invTranslit} onChange={(e) => setInvTranslit(e.target.value)} required />
            <textarea className={inputCls} rows={3} placeholder="Traduction française" value={invFrench} onChange={(e) => setInvFrench(e.target.value)} required />
            <input className={inputCls} placeholder="Référence authentique exacte" value={invSource} onChange={(e) => setInvSource(e.target.value)} required />
            <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer disabled:opacity-50">
              Publier l’invocation
            </button>
          </form>

          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {invocations.map((i) => (
              <div key={i.id} className="py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{i.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">{i.category} · {i.isCloud ? 'Firestore' : 'Base vérifiée'}</p>
                </div>
                {i.isCloud && (
                  <button type="button" onClick={() => void handleDeleteCloud('invocations', i.id)} aria-label={`Supprimer ${i.title}`} className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'quiz' && (
        <div className="space-y-8">
          <form onSubmit={(e) => void handleCreateQuiz(e)} className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="font-display text-2xl font-semibold">Nouvelle question de quiz</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select className={inputCls} value={qCategory} onChange={(e) => setQCategory(e.target.value as QuizCategory)}>
                {['Coran', 'Piliers', 'Prophètes', 'Sira'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className={inputCls} value={qDifficulty} onChange={(e) => setQDifficulty(e.target.value as QuizDifficulty)}>
                {['Facile', 'Moyen', 'Avancé'].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <input className={inputCls} placeholder="Énoncé de la question" value={qText} onChange={(e) => setQText(e.target.value)} required />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className={inputCls} placeholder="Option 1" value={qOpt0} onChange={(e) => setQOpt0(e.target.value)} required />
              <input className={inputCls} placeholder="Option 2" value={qOpt1} onChange={(e) => setQOpt1(e.target.value)} required />
              <input className={inputCls} placeholder="Option 3 (optionnel)" value={qOpt2} onChange={(e) => setQOpt2(e.target.value)} />
              <input className={inputCls} placeholder="Option 4 (optionnel)" value={qOpt3} onChange={(e) => setQOpt3(e.target.value)} />
            </div>
            <select className={inputCls} value={qCorrect} onChange={(e) => setQCorrect(Number(e.target.value))}>
              <option value={0}>Bonne réponse : Option 1</option>
              <option value={1}>Bonne réponse : Option 2</option>
              <option value={2}>Bonne réponse : Option 3</option>
              <option value={3}>Bonne réponse : Option 4</option>
            </select>
            <textarea className={inputCls} rows={3} placeholder="Explication sourcée" value={qExplanation} onChange={(e) => setQExplanation(e.target.value)} required />
            <input className={inputCls} placeholder="Source religieuse exacte" value={qSource} onChange={(e) => setQSource(e.target.value)} required />
            <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer disabled:opacity-50">
              Publier la question
            </button>
          </form>

          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {quizQuestions.map((q) => (
              <div key={q.id} className="py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{q.question}</p>
                  <p className="text-xs text-[var(--text-muted)]">{q.category} · {q.isCloud ? 'Firestore' : 'Base vérifiée'}</p>
                </div>
                {q.isCloud && (
                  <button type="button" onClick={() => void handleDeleteCloud('quiz_questions', q.id)} aria-label={`Supprimer ${q.question}`} className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'reciters' && (
        <div className="space-y-8">
          <form onSubmit={(e) => void handleCreateReciter(e)} className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
            <div>
              <h2 className="font-display text-2xl font-semibold">Ajouter une fiche récitateur</h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Vérification automatique anti-doublon. Laissez le pays, la biographie ou la photo vides s’ils ne sont pas vérifiés.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input className={inputCls} placeholder="Nom complet vérifié" value={recName} onChange={(e) => setRecName(e.target.value)} required />
              <input className={inputCls} placeholder="Pays d’origine (optionnel)" value={recCountry} onChange={(e) => setRecCountry(e.target.value)} />
              <select className={inputCls} value={recEra} onChange={(e) => setRecEra(e.target.value as ReciterEra)}>
                <option value="non_precise">Époque non précisée</option>
                <option value="ancien">Ancien / Historique</option>
                <option value="moderne">Contemporain</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className={inputCls} placeholder="URL photo autorisée https:// (optionnel)" value={recPhotoUrl} onChange={(e) => setRecPhotoUrl(e.target.value)} />
              <input className={inputCls} placeholder="ID Al-Quran Cloud verset par verset (optionnel)" value={recAyahId} onChange={(e) => setRecAyahId(e.target.value)} />
            </div>
            <textarea className={inputCls} rows={3} placeholder="Biographie vérifiée uniquement (optionnel)" value={recBio} onChange={(e) => setRecBio(e.target.value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className={inputCls} placeholder="Source des données (ex. MP3Quran / Archive officielle)" value={recSource} onChange={(e) => setRecSource(e.target.value)} required />
              <input className={inputCls} placeholder="Droits d’utilisation / licence" value={recLicense} onChange={(e) => setRecLicense(e.target.value)} required />
            </div>
            <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer disabled:opacity-50">
              Ajouter le récitateur
            </button>
          </form>

          <form onSubmit={(e) => void handleCreateRecording(e)} className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
            <div>
              <h2 className="font-display text-2xl font-semibold">Ajouter un enregistrement audio</h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Rattachez un serveur MP3 (001.mp3..114.mp3) ou un fichier MP3 unique HTTPS à un récitateur existant.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className={inputCls} placeholder="ID récitateur (ex. mp3q_54 ou cloud)" value={recdReciterId} onChange={(e) => setRecdReciterId(e.target.value)} required list="admin-reciter-ids" />
              <datalist id="admin-reciter-ids">
                {reciters.slice(0, 60).map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </datalist>
              <input className={inputCls} placeholder="Titre du mushaf / enregistrement" value={recdTitle} onChange={(e) => setRecdTitle(e.target.value)} required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select className={inputCls} value={recdRewayaId} onChange={(e) => setRecdRewayaId(Number(e.target.value))}>
                {RIWAYAT_CATALOG.map((rw) => (
                  <option key={rw.id} value={rw.id}>{rw.shortLabel} ({rw.qiraaReader})</option>
                ))}
              </select>
              <select className={inputCls} value={recdStyle} onChange={(e) => setRecdStyle(e.target.value as RecitationStyle)}>
                <option value="Murattal">Murattal / Psalmodié</option>
                <option value="Mujawwad">Mujawwad</option>
                <option value="Muallim">Muallim / Éducateur</option>
                <option value="Non précisé">Non précisé</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input className={`${inputCls} flex-1`} placeholder="URL HTTPS du dossier serveur (ex. https://cdn.../r1/) ou .mp3" value={recdUrl} onChange={(e) => setRecdUrl(e.target.value)} required />
              <button
                type="button"
                disabled={probeBusy || !recdUrl.trim()}
                onClick={() => void handleProbeUrl()}
                className="px-4 py-2 border border-[var(--border-hairline)] text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                {probeBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Tester le lien audio
              </button>
            </div>
            {probeStatus && (
              <div className={`px-3 py-2 text-xs border flex items-center gap-2 ${probeStatus.ok ? 'border-[var(--brand-emerald)]/40 text-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)]' : 'border-red-500/40 text-red-700 dark:text-red-300 bg-red-500/10'}`}>
                {probeStatus.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span className="break-all">{probeStatus.text}</span>
              </div>
            )}
            <div className="space-y-1">
              <input className={inputCls} placeholder="Sourates disponibles (ex. 1,2,18,36 ou 1-114 pour complet)" value={recdSurahsText} onChange={(e) => setRecdSurahsText(e.target.value)} required />
              {(() => {
                const nums = recdSurahsText.trim() === '1-114' || recdSurahsText.trim().toLowerCase() === 'all'
                  ? Array.from({ length: 114 }, (_, i) => i + 1)
                  : parseSurahList(recdSurahsText);
                const missing = getMissingSurahs(nums);
                return (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {nums.length} / 114 sourate(s) associée(s)
                    {missing.length > 0 && missing.length <= 20 ? ` · Manquantes : ${missing.join(', ')}` : missing.length > 20 ? ` · ${missing.length} sourates manquantes` : ' · Coran complet'}
                  </p>
                );
              })()}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className={inputCls} placeholder="Source audio (ex. MP3Quran / Éditeur autorisé)" value={recdSource} onChange={(e) => setRecdSource(e.target.value)} required />
              <input className={inputCls} placeholder="Droits d’utilisation / licence" value={recdLicense} onChange={(e) => setRecdLicense(e.target.value)} required />
            </div>
            <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer disabled:opacity-50">
              Publier l’enregistrement
            </button>
          </form>

          <div className="space-y-4">
            <h3 className="font-display text-xl font-semibold">
              Récitateurs Firestore ({cloudReciters.length}) &amp; Enregistrements ({cloudRecordings.length})
            </h3>
            {cloudReciters.length === 0 && cloudRecordings.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                Aucun ajout personnalisé dans Firestore pour l’instant. Le catalogue principal charge automatiquement {reciters.length} récitateurs depuis MP3Quran.net v3.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                {cloudReciters.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{r.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">ID : {r.id} · {r.country || 'Pays non précisé'} · {r.sourceName}</p>
                    </div>
                    <button type="button" onClick={() => void handleDeleteCloud('reciters', r.id)} aria-label={`Supprimer ${r.name}`} className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {cloudRecordings.map((rec) => {
                  const missingCount = 114 - rec.surahNumbers.length;
                  return (
                    <div key={rec.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[var(--text-primary)]">{rec.title}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Récitateur : {rec.reciterId} · {rec.surahNumbers.length}/114 sourates
                          {missingCount > 0 ? ` (${missingCount} manquantes)` : ' (Complet)'}
                        </p>
                      </div>
                      <button type="button" onClick={() => void handleDeleteCloud('recordings', rec.id)} aria-label={`Supprimer ${rec.title}`} className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'updates' && (
        <AdminUpdatesPanel onToast={showToast} />
      )}

      {tab === 'security' && (
        <AdminSecurityDashboard />
      )}
    </div>
  );
};
