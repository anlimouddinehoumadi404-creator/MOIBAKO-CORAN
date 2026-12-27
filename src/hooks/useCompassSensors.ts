import { useCallback, useEffect, useRef, useState } from 'react';
import {
  assessCompassAccuracy,
  detectMagneticInterference,
  interpolateAngleCircular,
  wrapDegrees,
  type CompassAccuracyAssessment,
} from '../utils/compassMath';

export type SensorStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'no_signal'
  | 'permission_denied'
  | 'unsupported'
  | 'insecure_context'
  | 'error';

export type SensorProviderName =
  | 'AbsoluteOrientationSensor'
  | 'webkitCompassHeading'
  | 'deviceorientationabsolute'
  | 'deviceorientation'
  | 'Magnetometer'
  | null;

export interface HardwareDiagnostics {
  hasDeviceOrientation: boolean;
  hasAbsoluteOrientationSensor: boolean;
  hasMagnetometerApi: boolean;
  hasAccelerometerApi: boolean;
  hasGyroscopeApi: boolean;
  isSecureContext: boolean;
  magnetometerState: 'unknown' | 'active' | 'unsupported' | 'denied' | 'error';
  accelerometerState: 'unknown' | 'active' | 'unsupported' | 'denied' | 'error';
  gyroscopeState: 'unknown' | 'active' | 'unsupported' | 'denied' | 'error';
  tiltDeg: number | null;
  magneticFieldUt: number | null;
  magneticInterference: boolean;
  angularSpeedRadS: number | null;
  screenAngleDeg: number;
}

export type RotationTrend = 'left' | 'right' | 'steady' | 'none';

export interface CompassSensorState {
  headingDeg: number | null;
  isAbsolute: boolean;
  accuracyDeg: number | null;
  status: SensorStatus;
  provider: SensorProviderName;
  errorMessage: string | null;
  assessment: CompassAccuracyAssessment;
  diagnostics: HardwareDiagnostics;
  rotationTrend: RotationTrend;
  lastDeltaDeg: number;
  lastUpdatedAt: number | null;
  enableSensors: () => Promise<void>;
  disableSensors: () => void;
}

interface DeviceOrientationEventWithiOS extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationEventStatic {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface GenericSensorInstance extends EventTarget {
  start: () => void;
  stop: () => void;
  x?: number;
  y?: number;
  z?: number;
  quaternion?: number[];
  addEventListener: (type: string, listener: (evt: Event) => void) => void;
}

type GenericSensorCtor = new (opts?: { frequency?: number; referenceFrame?: string }) => GenericSensorInstance;

function quaternionToHeadingDeg(q: number[]): number | null {
  if (q.length < 4) return null;
  const [x, y, z, w] = q;
  // Yaw (azimuth) from device quaternion in ENU reference frame
  const sinyCosp = 2 * (w * z + x * y);
  const cosyCosp = 1 - 2 * (y * y + z * z);
  const yawRad = Math.atan2(sinyCosp, cosyCosp);
  if (!Number.isFinite(yawRad)) return null;
  // Convert counter-clockwise yaw from East/North to clockwise compass bearing (0° = North, 90° = East)
  return wrapDegrees((-yawRad * 180) / Math.PI);
}

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  const angle = window.screen?.orientation?.angle;
  if (typeof angle === 'number' && Number.isFinite(angle)) return angle;
  return 0;
}

function getInitialDiagnostics(): HardwareDiagnostics {
  const w = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
  return {
    hasDeviceOrientation: typeof DeviceOrientationEvent !== 'undefined',
    hasAbsoluteOrientationSensor: typeof w.AbsoluteOrientationSensor === 'function',
    hasMagnetometerApi: typeof w.Magnetometer === 'function',
    hasAccelerometerApi: typeof w.Accelerometer === 'function',
    hasGyroscopeApi: typeof w.Gyroscope === 'function',
    isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
    magnetometerState: typeof w.Magnetometer === 'function' ? 'unknown' : 'unsupported',
    accelerometerState: typeof w.Accelerometer === 'function' ? 'unknown' : 'unsupported',
    gyroscopeState: typeof w.Gyroscope === 'function' ? 'unknown' : 'unsupported',
    tiltDeg: null,
    magneticFieldUt: null,
    magneticInterference: false,
    angularSpeedRadS: null,
    screenAngleDeg: getScreenOrientationAngle(),
  };
}

/**
 * Hook d'accès honnête aux capteurs matériels de boussole (Web APIs).
 * Ne simule JAMAIS un cap ou une rotation : si aucun capteur réel ne répond,
 * headingDeg reste strictement `null` et le statut explique la cause exacte.
 */
export function useCompassSensors(): CompassSensorState {
  const [headingDeg, setHeadingDeg] = useState<number | null>(null);
  const [isAbsolute, setIsAbsolute] = useState(false);
  const [accuracyDeg, setAccuracyDeg] = useState<number | null>(null);
  const [status, setStatus] = useState<SensorStatus>('idle');
  const [provider, setProvider] = useState<SensorProviderName>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [rotationTrend, setRotationTrend] = useState<RotationTrend>('none');
  const [lastDeltaDeg, setLastDeltaDeg] = useState(0);
  const [diagnostics, setDiagnostics] = useState<HardwareDiagnostics>(() => getInitialDiagnostics());

  const smoothedHeadingRef = useRef<number | null>(null);
  const cleanupFnsRef = useRef<Array<() => void>>([]);
  const noSignalTimerRef = useRef<number | null>(null);
  const receivedSignalRef = useRef(false);
  const lastSampleTsRef = useRef(0);

  const stopAll = useCallback(() => {
    if (noSignalTimerRef.current !== null) {
      window.clearTimeout(noSignalTimerRef.current);
      noSignalTimerRef.current = null;
    }
    for (const fn of cleanupFnsRef.current) {
      try {
        fn();
      } catch {
        // Ignore teardown errors on partially initialized sensors
      }
    }
    cleanupFnsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      stopAll();
    };
  }, [stopAll]);

  const commitHeading = useCallback(
    (rawHeading: number, abs: boolean, source: SensorProviderName, acc: number | null) => {
      if (!Number.isFinite(rawHeading)) return;
      const now = Date.now();
      // Throttle UI updates to ~15 Hz to keep rendering smooth and battery-friendly
      if (now - lastSampleTsRef.current < 65) return;
      lastSampleTsRef.current = now;

      receivedSignalRef.current = true;
      if (noSignalTimerRef.current !== null) {
        window.clearTimeout(noSignalTimerRef.current);
        noSignalTimerRef.current = null;
      }

      const normalized = wrapDegrees(rawHeading);
      const prev = smoothedHeadingRef.current;
      if (prev !== null) {
        const delta = ((normalized - prev + 540) % 360) - 180;
        setLastDeltaDeg(delta);
        if (Math.abs(delta) < 1.2) setRotationTrend('steady');
        else setRotationTrend(delta > 0 ? 'right' : 'left');
      } else {
        setRotationTrend('steady');
        setLastDeltaDeg(0);
      }

      const next =
        prev === null
          ? normalized
          : interpolateAngleCircular(prev, normalized, 0.28);
      smoothedHeadingRef.current = next;

      setHeadingDeg(next);
      setIsAbsolute(abs);
      setProvider(source);
      setAccuracyDeg(acc);
      setStatus('active');
      setErrorMessage(null);
      setLastUpdatedAt(now);
    },
    [],
  );

  const disableSensors = useCallback(() => {
    stopAll();
    smoothedHeadingRef.current = null;
    receivedSignalRef.current = false;
    setHeadingDeg(null);
    setIsAbsolute(false);
    setAccuracyDeg(null);
    setProvider(null);
    setStatus('idle');
    setErrorMessage(null);
    setRotationTrend('none');
    setLastDeltaDeg(0);
    setLastUpdatedAt(null);
  }, [stopAll]);

  const enableSensors = useCallback(async () => {
    stopAll();
    smoothedHeadingRef.current = null;
    receivedSignalRef.current = false;
    setErrorMessage(null);

    if (typeof window === 'undefined') {
      setStatus('unsupported');
      return;
    }

    if (!window.isSecureContext) {
      setStatus('insecure_context');
      setErrorMessage(
        'Les capteurs de boussole exigent une connexion sécurisée HTTPS. Ouvrez l’application via HTTPS.',
      );
      return;
    }

    const diag = getInitialDiagnostics();
    setDiagnostics(diag);

    if (
      !diag.hasDeviceOrientation &&
      !diag.hasAbsoluteOrientationSensor &&
      !diag.hasMagnetometerApi
    ) {
      setStatus('unsupported');
      setErrorMessage(
        'Ce navigateur ou cet appareil n’expose pas de capteur de boussole (magnétomètre / orientation).',
      );
      return;
    }

    setStatus('requesting');

    // iOS 13+ requires explicit user-gesture permission prompt
    const iOSStatic = DeviceOrientationEvent as unknown as DeviceOrientationEventStatic;
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof iOSStatic.requestPermission === 'function') {
      try {
        const perm = await iOSStatic.requestPermission();
        if (perm !== 'granted') {
          setStatus('permission_denied');
          setErrorMessage(
            'Permission d’accès aux capteurs refusée. Autorisez l’orientation dans les réglages de votre navigateur ou suivez le relèvement théorique affiché.',
          );
          return;
        }
      } catch {
        setStatus('permission_denied');
        setErrorMessage(
          'Impossible d’obtenir l’autorisation d’accès aux capteurs sur cet appareil.',
        );
        return;
      }
    }

    const w = window as unknown as Record<string, unknown>;
    let startedAnyListener = false;

    // 1. Generic Sensor API: AbsoluteOrientationSensor (Android Chrome)
    if (typeof w.AbsoluteOrientationSensor === 'function') {
      try {
        const Ctor = w.AbsoluteOrientationSensor as GenericSensorCtor;
        const sensor = new Ctor({ frequency: 15, referenceFrame: 'device' });
        sensor.addEventListener('reading', () => {
          if (Array.isArray(sensor.quaternion)) {
            const h = quaternionToHeadingDeg(sensor.quaternion);
            if (h !== null) {
              commitHeading(wrapDegrees(h + getScreenOrientationAngle()), true, 'AbsoluteOrientationSensor', null);
            }
          }
        });
        sensor.addEventListener('error', (evt: Event) => {
          const errName = (evt as { error?: { name?: string } }).error?.name;
          if (errName === 'NotAllowedError') {
            setErrorMessage('Accès au capteur d’orientation absolue refusé par le navigateur.');
          }
        });
        sensor.start();
        startedAnyListener = true;
        cleanupFnsRef.current.push(() => sensor.stop());
      } catch {
        // Fallback smoothly to deviceorientationabsolute / deviceorientation
      }
    }

    // 2. Magnetometer (diagnostics + raw magnetic field µT)
    if (typeof w.Magnetometer === 'function') {
      try {
        const MagCtor = w.Magnetometer as GenericSensorCtor;
        const mag = new MagCtor({ frequency: 5 });
        mag.addEventListener('reading', () => {
          if (
            typeof mag.x === 'number' &&
            typeof mag.y === 'number' &&
            typeof mag.z === 'number'
          ) {
            const norm = Math.sqrt(mag.x * mag.x + mag.y * mag.y + mag.z * mag.z);
            const rounded = Number.isFinite(norm) ? Math.round(norm * 10) / 10 : null;
            setDiagnostics((prev) => ({
              ...prev,
              magnetometerState: 'active',
              magneticFieldUt: rounded ?? prev.magneticFieldUt,
              magneticInterference: detectMagneticInterference(rounded ?? prev.magneticFieldUt),
            }));
          }
        });
        mag.addEventListener('error', (evt: Event) => {
          const errName = (evt as { error?: { name?: string } }).error?.name;
          setDiagnostics((prev) => ({
            ...prev,
            magnetometerState: errName === 'NotAllowedError' ? 'denied' : 'error',
          }));
        });
        mag.start();
        cleanupFnsRef.current.push(() => mag.stop());
      } catch {
        setDiagnostics((prev) => ({ ...prev, magnetometerState: 'error' }));
      }
    }

    // 3. Accelerometer (device flatness / tilt diagnostics)
    if (typeof w.Accelerometer === 'function') {
      try {
        const AccCtor = w.Accelerometer as GenericSensorCtor;
        const acc = new AccCtor({ frequency: 4 });
        acc.addEventListener('reading', () => {
          if (
            typeof acc.x === 'number' &&
            typeof acc.y === 'number' &&
            typeof acc.z === 'number'
          ) {
            const norm = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
            if (norm > 0.1) {
              const cosTilt = Math.max(-1, Math.min(1, Math.abs(acc.z) / norm));
              const tilt = Math.round((Math.acos(cosTilt) * 180) / Math.PI);
              setDiagnostics((prev) => ({ ...prev, accelerometerState: 'active', tiltDeg: tilt }));
            }
          }
        });
        acc.addEventListener('error', (evt: Event) => {
          const errName = (evt as { error?: { name?: string } }).error?.name;
          setDiagnostics((prev) => ({
            ...prev,
            accelerometerState: errName === 'NotAllowedError' ? 'denied' : 'error',
          }));
        });
        acc.start();
        cleanupFnsRef.current.push(() => acc.stop());
      } catch {
        setDiagnostics((prev) => ({ ...prev, accelerometerState: 'error' }));
      }
    }

    // 3b. Gyroscope (real angular speed diagnostics rad/s)
    if (typeof w.Gyroscope === 'function') {
      try {
        const GyroCtor = w.Gyroscope as GenericSensorCtor;
        const gyro = new GyroCtor({ frequency: 5 });
        gyro.addEventListener('reading', () => {
          if (
            typeof gyro.x === 'number' &&
            typeof gyro.y === 'number' &&
            typeof gyro.z === 'number'
          ) {
            const speed = Math.sqrt(gyro.x * gyro.x + gyro.y * gyro.y + gyro.z * gyro.z);
            setDiagnostics((prev) => ({
              ...prev,
              gyroscopeState: 'active',
              angularSpeedRadS: Number.isFinite(speed) ? Math.round(speed * 100) / 100 : prev.angularSpeedRadS,
            }));
          }
        });
        gyro.addEventListener('error', (evt: Event) => {
          const errName = (evt as { error?: { name?: string } }).error?.name;
          setDiagnostics((prev) => ({
            ...prev,
            gyroscopeState: errName === 'NotAllowedError' ? 'denied' : 'error',
          }));
        });
        gyro.start();
        cleanupFnsRef.current.push(() => gyro.stop());
      } catch {
        setDiagnostics((prev) => ({ ...prev, gyroscopeState: 'error' }));
      }
    }

    // 4. DeviceOrientationEvent (iOS webkitCompassHeading + Android deviceorientationabsolute)
    let gotAbsoluteEvent = false;

    const onAbsoluteOrientation = (event: Event) => {
      const e = event as DeviceOrientationEventWithiOS;
      if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
        gotAbsoluteEvent = true;
        commitHeading(wrapDegrees(360 - e.alpha), true, 'deviceorientationabsolute', null);
      }
      if (typeof e.beta === 'number' && typeof e.gamma === 'number') {
        const tilt = Math.round(Math.min(90, Math.sqrt(e.beta * e.beta + e.gamma * e.gamma)));
        setDiagnostics((prev) => (prev.accelerometerState === 'active' ? prev : { ...prev, tiltDeg: tilt }));
      }
    };

    const onStandardOrientation = (event: Event) => {
      const e = event as DeviceOrientationEventWithiOS;
      if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
        const acc =
          typeof e.webkitCompassAccuracy === 'number' &&
          Number.isFinite(e.webkitCompassAccuracy) &&
          e.webkitCompassAccuracy >= 0
            ? e.webkitCompassAccuracy
            : null;
        commitHeading(e.webkitCompassHeading, true, 'webkitCompassHeading', acc);
        return;
      }
      if (!gotAbsoluteEvent && typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
        commitHeading(
          wrapDegrees(360 - e.alpha),
          Boolean(e.absolute),
          e.absolute ? 'deviceorientationabsolute' : 'deviceorientation',
          null,
        );
      }
      if (typeof e.beta === 'number' && typeof e.gamma === 'number') {
        const tilt = Math.round(Math.min(90, Math.sqrt(e.beta * e.beta + e.gamma * e.gamma)));
        setDiagnostics((prev) => (prev.accelerometerState === 'active' ? prev : { ...prev, tiltDeg: tilt }));
      }
    };

    if (diag.hasDeviceOrientation) {
      window.addEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
      window.addEventListener('deviceorientation', onStandardOrientation, true);
      startedAnyListener = true;
      cleanupFnsRef.current.push(() => {
        window.removeEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
        window.removeEventListener('deviceorientation', onStandardOrientation, true);
      });
    }

    if (!startedAnyListener) {
      setStatus('unsupported');
      setErrorMessage('Aucun capteur compatible n’a pu être démarré sur cet appareil.');
      return;
    }

    // Honest timeout: if no real hardware event arrives within 2.5s, report no_signal instead of faking North!
    noSignalTimerRef.current = window.setTimeout(() => {
      if (!receivedSignalRef.current) {
        setStatus('no_signal');
        setErrorMessage(
          'Magnétomètre indisponible ou bloqué par ce navigateur (fréquent sur ordinateur). Utilisez le relèvement théorique affiché ou ouvrez sur un téléphone compatible.',
        );
      }
    }, 2500);
  }, [commitHeading, stopAll]);

  const assessment = assessCompassAccuracy({
    hasLiveHeading: status === 'active' && headingDeg !== null,
    isAbsolute,
    accuracyDeg,
  });

  return {
    headingDeg,
    isAbsolute,
    accuracyDeg,
    status,
    provider,
    errorMessage,
    assessment,
    diagnostics,
    rotationTrend,
    lastDeltaDeg,
    lastUpdatedAt,
    enableSensors,
    disableSensors,
  };
}
