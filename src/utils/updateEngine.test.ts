import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareSha256,
  compareVersions,
  detectPlatformKind,
  evaluateUpdateStatus,
  findLatestApkRelease,
  findLatestPlayStoreRelease,
  getUpdateDismissKey,
  isSafeHttpsUrl,
  parseSemver,
  splitLinesToList,
  validateReleaseDraft,
} from './updateEngine';
import type { AppReleaseDoc } from '../types';

function makeRelease(overrides: Partial<AppReleaseDoc>): AppReleaseDoc {
  return {
    id: 'rel_1_1_0',
    version: '1.1.0',
    title: 'Mise à jour 1.1.0',
    releaseNotes: 'Améliorations générales.',
    addedFeatures: ['Nouveau module'],
    improvements: ['Performance améliorée'],
    fixes: ['Correction mineure'],
    removedFeatures: [],
    isMandatory: false,
    minSupportedVersion: '',
    downloadUrl: '',
    playStoreUrl: '',
    sha256Checksum: '',
    distributionMode: 'web_pwa',
    status: 'published',
    publishedAt: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

test('parseSemver and compareVersions handle standard and prerelease versions', () => {
  assert.deepEqual(parseSemver('1.2.3'), { major: 1, minor: 2, patch: 3, prerelease: '' });
  assert.deepEqual(parseSemver('v2.0.1-beta.1'), { major: 2, minor: 0, patch: 1, prerelease: 'beta.1' });
  assert.equal(parseSemver('invalid'), null);
  assert.ok(compareVersions('1.1.0', '1.0.9') > 0);
  assert.ok(compareVersions('2.0.0', '1.9.9') > 0);
  assert.ok(compareVersions('1.0.0', '1.0.0-rc.1') > 0);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.ok(compareVersions('0.9.0', '1.0.0') < 0);
});

test('evaluateUpdateStatus returns none when already up to date', () => {
  const res = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-111',
    serverInfo: {
      version: '1.0.0',
      buildId: '1.0.0-111',
      builtAt: null,
      environment: 'production',
      checkedAt: '2026-12-25T10:00:00.000Z',
    },
    releases: [makeRelease({ version: '1.0.0' })],
    swUpdateReady: false,
  });
  assert.equal(res.hasUpdate, false);
  assert.equal(res.isMandatory, false);
  assert.equal(res.reason, 'none');
});

test('evaluateUpdateStatus ignores disabled releases', () => {
  const res = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: null,
    serverInfo: null,
    releases: [makeRelease({ version: '2.0.0', status: 'disabled', isMandatory: true })],
    swUpdateReady: false,
  });
  assert.equal(res.hasUpdate, false);
  assert.equal(res.isMandatory, false);
});

test('evaluateUpdateStatus enforces mandatory update when newer release or minSupportedVersion requires it', () => {
  const res = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: null,
    serverInfo: null,
    releases: [
      makeRelease({ id: 'rel_1_1_0', version: '1.1.0', isMandatory: true }),
      makeRelease({ id: 'rel_1_2_0', version: '1.2.0', isMandatory: false }),
    ],
    swUpdateReady: false,
    dismissedVersion: '1.2.0',
  });
  assert.equal(res.hasUpdate, true);
  assert.equal(res.isMandatory, true);
  assert.equal(res.canDismiss, false);
  assert.equal(res.targetVersion, '1.2.0');

  const resMin = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: null,
    serverInfo: null,
    releases: [makeRelease({ version: '1.5.0', isMandatory: false, minSupportedVersion: '1.2.0' })],
    swUpdateReady: false,
  });
  assert.equal(resMin.isMandatory, true);
  assert.equal(resMin.canDismiss, false);
});

test('evaluateUpdateStatus detects production server build change and waiting Service Worker', () => {
  const resSw = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: null,
    releases: [],
    swUpdateReady: true,
  });
  assert.equal(resSw.hasUpdate, true);
  assert.equal(resSw.reason, 'sw_waiting');

  const resSrv = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: {
      version: '1.0.0',
      buildId: '1.0.0-bbb',
      builtAt: '2026-12-25T10:00:00.000Z',
      environment: 'production',
      checkedAt: '2026-12-25T10:00:00.000Z',
    },
    releases: [],
    swUpdateReady: false,
  });
  assert.equal(resSrv.hasUpdate, true);
  assert.equal(resSrv.reason, 'server_build');
});

test('evaluateUpdateStatus respects dismissal for optional server_build and sw_waiting until a newer build arrives', () => {
  const serverInfoV110 = {
    version: '1.1.0',
    buildId: '1.1.0-testbuild',
    builtAt: '2026-12-25T10:00:00.000Z',
    environment: 'production' as const,
    checkedAt: '2026-12-25T10:00:00.000Z',
  };

  const initialSrv = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: serverInfoV110,
    releases: [],
    swUpdateReady: false,
  });
  assert.equal(initialSrv.canDismiss, true);
  const srvKey = getUpdateDismissKey(initialSrv, serverInfoV110, '1.0.0-aaa');
  assert.equal(srvKey, '1.1.0-testbuild');

  const dismissedSrv = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: serverInfoV110,
    releases: [],
    swUpdateReady: false,
    dismissedVersion: srvKey,
  });
  assert.equal(dismissedSrv.hasUpdate, true);
  assert.equal(dismissedSrv.canDismiss, false);

  const newerBuildSrv = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: { ...serverInfoV110, buildId: '1.1.0-nextbuild' },
    releases: [],
    swUpdateReady: false,
    dismissedVersion: srvKey,
  });
  assert.equal(newerBuildSrv.canDismiss, true);

  const initialSw = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: null,
    releases: [],
    swUpdateReady: true,
  });
  const swKey = getUpdateDismissKey(initialSw, null, '1.0.0-aaa');
  assert.equal(swKey, '1.0.0');

  const dismissedSw = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: null,
    releases: [],
    swUpdateReady: true,
    dismissedVersion: swKey,
  });
  assert.equal(dismissedSw.hasUpdate, true);
  assert.equal(dismissedSw.canDismiss, false);

  const swWithNewBuild = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: { ...serverInfoV110, version: '1.0.0', buildId: '1.0.0-ccc' },
    releases: [],
    swUpdateReady: true,
    dismissedVersion: swKey,
  });
  assert.equal(swWithNewBuild.canDismiss, true);

  // Mandatory update remains non-dismissible even if dismissedVersion matches
  const mandatoryEval = evaluateUpdateStatus({
    currentVersion: '1.0.0',
    currentBuildId: '1.0.0-aaa',
    serverInfo: serverInfoV110,
    releases: [makeRelease({ version: '1.1.0', isMandatory: true })],
    swUpdateReady: true,
    dismissedVersion: '1.1.0',
  });
  assert.equal(mandatoryEval.isMandatory, true);
  assert.equal(mandatoryEval.canDismiss, false);
});

test('validateReleaseDraft blocks insecure URLs, invalid semver and bad checksums', () => {
  assert.equal(isSafeHttpsUrl('https://example.com/moibako.apk'), true);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('http://insecure.example.com/app.apk'), false);

  const valid = validateReleaseDraft({
    version: '1.1.0',
    title: 'Version 1.1.0',
    releaseNotes: 'Notes',
    addedFeatures: ['Feature A'],
    improvements: [],
    fixes: [],
    removedFeatures: [],
    isMandatory: false,
    minSupportedVersion: '1.0.0',
    downloadUrl: 'https://example.com/moibako-1.1.0.apk',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.moibako.coran',
    sha256Checksum: 'a'.repeat(64),
    distributionMode: 'hybrid',
  });
  assert.equal(valid, null);

  assert.notEqual(
    validateReleaseDraft({
      version: 'bad',
      title: 'Ok',
      releaseNotes: '',
      addedFeatures: [],
      improvements: [],
      fixes: [],
      removedFeatures: [],
      isMandatory: false,
      minSupportedVersion: '',
      downloadUrl: '',
      playStoreUrl: '',
      sha256Checksum: '',
      distributionMode: 'web_pwa',
    }),
    null,
  );

  assert.notEqual(
    validateReleaseDraft({
      version: '1.1.0',
      title: 'Ok',
      releaseNotes: '',
      addedFeatures: [],
      improvements: [],
      fixes: [],
      removedFeatures: [],
      isMandatory: false,
      minSupportedVersion: '',
      downloadUrl: 'javascript:alert(1)',
      playStoreUrl: '',
      sha256Checksum: '',
      distributionMode: 'android_apk',
    }),
    null,
  );

  assert.equal(compareSha256('A'.repeat(64), 'a'.repeat(64)), true);
  assert.equal(compareSha256('b'.repeat(64), 'a'.repeat(64)), false);
  assert.equal(compareSha256('short', 'a'.repeat(64)), false);
});

test('splitLinesToList strips bullets and caps items, detectPlatformKind classifies accurately', () => {
  assert.deepEqual(splitLinesToList('- Ajout audio\n• Correction Qibla\n\n* Mode sombre'), [
    'Ajout audio',
    'Correction Qibla',
    'Mode sombre',
  ]);
  assert.equal(detectPlatformKind('Mozilla/5.0 Android 14', false), 'android_browser');
  assert.equal(detectPlatformKind('Mozilla/5.0 iPhone OS 18', false), 'ios_browser');
  assert.equal(detectPlatformKind('Mozilla/5.0 X11 Linux', false), 'desktop_web');
  assert.equal(detectPlatformKind('Mozilla/5.0 Android 14', true), 'pwa_standalone');
});

test('findLatestApkRelease and findLatestPlayStoreRelease pick newest published HTTPS link only', () => {
  assert.equal(findLatestApkRelease([]), null);
  assert.equal(
    findLatestApkRelease([
      makeRelease({ id: 'dis', version: '3.0.0', status: 'disabled', downloadUrl: 'https://example.com/v3.apk' }),
      makeRelease({ id: 'http', version: '2.0.0', downloadUrl: 'http://insecure.example.com/v2.apk' }),
      makeRelease({ id: 'js', version: '2.5.0', downloadUrl: 'javascript:alert(1)' }),
    ]),
    null,
  );

  const apk = findLatestApkRelease([
    makeRelease({ id: 'v1', version: '1.1.0', downloadUrl: 'https://example.com/moibako-1.1.0.apk' }),
    makeRelease({ id: 'v2', version: '1.2.0', downloadUrl: 'https://example.com/moibako-1.2.0.apk' }),
    makeRelease({ id: 'v3_dis', version: '1.3.0', status: 'disabled', downloadUrl: 'https://example.com/moibako-1.3.0.apk' }),
  ]);
  assert.equal(apk?.id, 'v2');

  const play = findLatestPlayStoreRelease([
    makeRelease({
      id: 'p1',
      version: '1.0.0',
      playStoreUrl: 'https://play.google.com/store/apps/details?id=com.moibako.coran',
    }),
    makeRelease({
      id: 'p2_bad',
      version: '2.0.0',
      playStoreUrl: 'http://play.google.com/store/apps/details?id=com.moibako.coran',
    }),
  ]);
  assert.equal(play?.id, 'p1');
});
