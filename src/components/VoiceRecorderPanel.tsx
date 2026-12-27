import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Mic, Square, Trash2, AlertCircle } from 'lucide-react';
import {
  deleteVoiceRecording,
  getSupportedAudioMimeType,
  listVoiceRecordings,
  saveVoiceRecording,
  type VoiceRecordingRecord,
} from '../lib/memorizationAudioStore';
import { formatRecordingDuration } from '../utils/memorizationUtils';

interface VoiceRecorderPanelProps {
  ownerId: string;
  surahNumber: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  onToast: (msg: string) => void;
}

export const VoiceRecorderPanel: React.FC<VoiceRecorderPanelProps> = ({
  ownerId,
  surahNumber,
  surahName,
  startAyah,
  endAyah,
  onToast,
}) => {
  const [recordings, setRecordings] = useState<VoiceRecordingRecord[]>([]);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const refreshRecordings = useCallback(async () => {
    setLoadingList(true);
    const rows = await listVoiceRecordings(ownerId);
    setRecordings(rows);
    setLoadingList(false);
  }, [ownerId]);

  useEffect(() => {
    void refreshRecordings();
  }, [refreshRecordings]);

  // Create and revoke Blob URLs cleanly
  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const rec of recordings) {
      nextUrls[rec.id] = URL.createObjectURL(rec.blob);
    }
    setAudioUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [recordings]);

  const stopTracksAndTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore unmount stop error
        }
      }
      stopTracksAndTimer();
    };
  }, [stopTracksAndTimer]);

  const startRecording = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(
        'L’enregistrement vocal n’est pas pris en charge par ce navigateur. Utilisez Chrome ou Safari récent en HTTPS.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: finalType });
        stopTracksAndTimer();
        setIsRecording(false);
        setElapsedSec(0);

        if (blob.size < 200) {
          setErrorMsg('Enregistrement trop court. Veuillez réessayer.');
          return;
        }

        const record: VoiceRecordingRecord = {
          id: `vrec_${surahNumber}_${startAyah}_${endAyah}_${Date.now()}`,
          ownerId,
          surahNumber,
          surahName,
          startAyah,
          endAyah,
          durationSeconds,
          mimeType: finalType,
          sizeBytes: blob.size,
          createdAt: new Date().toISOString(),
          blob,
        };

        void saveVoiceRecording(record)
          .then(async () => {
            await refreshRecordings();
            onToast('Récitation enregistrée en privé sur cet appareil.');
          })
          .catch(() => {
            setErrorMsg('Impossible de sauvegarder l’enregistrement (espace local insuffisant).');
          });
      };

      startedAtRef.current = Date.now();
      recorder.start();
      setIsRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.round((Date.now() - startedAtRef.current) / 1000));
      }, 500);
    } catch (err) {
      stopTracksAndTimer();
      setIsRecording(false);
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMsg(
          'Accès au microphone refusé. Autorisez le microphone dans les réglages du navigateur ou du téléphone puis réessayez.',
        );
      } else if (name === 'NotFoundError') {
        setErrorMsg('Aucun microphone détecté sur cet appareil.');
      } else {
        setErrorMsg('Impossible de démarrer le microphone pour le moment.');
      }
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopTracksAndTimer();
      setIsRecording(false);
      setElapsedSec(0);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await deleteVoiceRecording(id, ownerId);
    if (ok) {
      await refreshRecordings();
      onToast('Enregistrement supprimé.');
    }
  };

  return (
    <section className="space-y-5" aria-label="Enregistrement vocal de mémorisation">
      <div className="p-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              Enregistrement vocal privé
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Enregistrez votre récitation de <strong>{surahName} ({startAyah}–{endAyah})</strong> pour vous réécouter et corriger vos erreurs.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--brand-emerald)] border border-[var(--brand-emerald)]/30 bg-[var(--brand-emerald-soft)] px-2.5 py-1">
            <Lock className="w-3.5 h-3.5" />
            Stocké uniquement sur cet appareil
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border-hairline)]">
          {!isRecording ? (
            <button
              type="button"
              onClick={() => void startRecording()}
              data-testid="start-voice-recording-btn"
              className="min-h-[42px] px-5 inline-flex items-center gap-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>Enregistrer ma récitation</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              data-testid="stop-voice-recording-btn"
              className="min-h-[42px] px-5 inline-flex items-center gap-2 bg-[var(--accent-gold)] text-[#0B0D0C] text-sm font-medium cursor-pointer"
            >
              <Square className="w-4 h-4" />
              <span>Arrêter et sauvegarder ({formatRecordingDuration(elapsedSec)})</span>
            </button>
          )}
          <span className="text-xs text-[var(--text-muted)]">
            {isRecording
              ? 'Microphone actif — récitez calmement puis appuyez sur Arrêter.'
              : 'L’autorisation du microphone vous sera demandée uniquement au clic.'}
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 border border-[var(--accent-gold)]/60 bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--accent-gold)] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          Mes enregistrements privés ({recordings.length})
        </h3>
        {loadingList ? (
          <p className="text-xs text-[var(--text-muted)] py-6 text-center">
            Chargement de vos enregistrements…
          </p>
        ) : recordings.length === 0 ? (
          <div className="p-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center space-y-1.5">
            <Mic className="w-6 h-6 text-[var(--accent-gold)] mx-auto" />
            <p className="text-sm text-[var(--text-primary)] font-medium">
              Aucun enregistrement vocal pour le moment.
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Vos fichiers audio restent strictement privés dans le stockage protégé de ce navigateur et ne sont jamais partagés.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {recordings.map((rec) => (
              <div key={rec.id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {rec.surahNumber}. {rec.surahName} ({rec.startAyah}–{rec.endAyah})
                    </p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      Durée : {formatRecordingDuration(rec.durationSeconds)} ·{' '}
                      {new Date(rec.createdAt).toLocaleString('fr-FR', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(rec.id)}
                    aria-label={`Supprimer l’enregistrement de ${rec.surahName}`}
                    className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {audioUrls[rec.id] && (
                  <audio
                    controls
                    preload="metadata"
                    src={audioUrls[rec.id]}
                    className="w-full h-10"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
