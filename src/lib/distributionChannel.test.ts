import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getReleaseChannelReadiness,
  reconcilePendingUpdate,
  resolveInstallChannel,
} from './distributionChannel';
import type { PendingUpdateRecord } from '../types';

test('resolveInstallChannel detects native bridge, Play referrer, user override, and web default honestly', () => {
  const webDef = resolveInstallChannel({
    fallbackVersion: '1.0.0',
    nativeBridge: null,
    documentReferrer: 'https://example.com',
  });
  assert.equal(webDef.detectedChannel, 'web_pwa');
  assert.equal(webDef.effectiveChannel, 'web_pwa');
  assert.equal(webDef.source, 'web_default');
  assert.equal(webDef.playInAppUpdateAvailable, false);
  assert.equal(webDef.nativeApkInstallerAvailable, false);

  const playRef = resolveInstallChannel({
    fallbackVersion: '1.0.0',
    nativeBridge: null,
    documentReferrer: 'android-app://com.android.vending',
  });
  assert.equal(playRef.detectedChannel, 'google_play');
  assert.equal(playRef.effectiveChannel, 'google_play');
  assert.equal(playRef.source, 'play_referrer');

  const nativePlay = resolveInstallChannel({
    fallbackVersion: '1.0.0',
    nativeBridge: {
      getInstallChannel: () => 'google_play',
      getInstalledAppVersion: () => 'v1.2.3',
      getAndroidApiLevel: () => 34,
      startPlayInAppUpdate: async () => ({ started: true, confirmedInstalled: false }),
    },
    documentReferrer: '',
  });
  assert.equal(nativePlay.detectedChannel, 'google_play');
  assert.equal(nativePlay.source, 'native_bridge');
  assert.equal(nativePlay.installedVersion, '1.2.3');
  assert.equal(nativePlay.androidApiLevel, 34);
  assert.equal(nativePlay.playInAppUpdateAvailable, true);
  assert.equal(nativePlay.nativeApkInstallerAvailable, false);

  const nativeApkWithOverride = resolveInstallChannel({
    fallbackVersion: '1.0.0',
    override: 'google_play',
    nativeBridge: {
      getInstallChannel: () => 'direct_apk',
      downloadAndInstallApk: async () => ({ started: true, confirmedInstalled: false }),
    },
  });
  assert.equal(nativeApkWithOverride.detectedChannel, 'direct_apk');
  assert.equal(nativeApkWithOverride.effectiveChannel, 'google_play');
  assert.equal(nativeApkWithOverride.source, 'user_override');
  assert.equal(nativeApkWithOverride.nativeApkInstallerAvailable, true);
});

test('getReleaseChannelReadiness checks both HTTPS channels and SHA-256 independently', () => {
  const dual = getReleaseChannelReadiness({
    downloadUrl: 'https://example.com/moibako-1.1.0.apk',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.moibako.coran',
    sha256Checksum: 'a'.repeat(64),
    distributionMode: 'hybrid',
  });
  assert.equal(dual.hasApkUrl, true);
  assert.equal(dual.hasPlayUrl, true);
  assert.equal(dual.hasSha256, true);
  assert.equal(dual.supportsWeb, true);
  assert.equal(dual.isDualReady, true);

  const incomplete = getReleaseChannelReadiness({
    downloadUrl: 'http://insecure.example.com/app.apk',
    playStoreUrl: '',
    sha256Checksum: 'short',
    distributionMode: 'android_apk',
  });
  assert.equal(incomplete.hasApkUrl, false);
  assert.equal(incomplete.hasPlayUrl, false);
  assert.equal(incomplete.hasSha256, false);
  assert.equal(incomplete.supportsWeb, false);
  assert.equal(incomplete.isDualReady, false);
});

test('reconcilePendingUpdate NEVER confirms success until actual installed version or buildId matches', () => {
  const pendingApk: PendingUpdateRecord = {
    targetVersion: '1.2.0',
    targetBuildId: null,
    initialVersion: '1.0.0',
    initialBuildId: '1.0.0-aaa',
    channel: 'direct_apk',
    startedAt: '2026-12-25T10:00:00.000Z',
    status: 'awaiting_confirmation',
  };

  // Still on 1.0.0 -> MUST stay awaiting_confirmation
  const stillOld = reconcilePendingUpdate(pendingApk, '1.0.0', '1.0.0-aaa', '2026-12-25T10:05:00.000Z');
  assert.equal(stillOld.confirmed, null);
  assert.deepEqual(stillOld.stillPending, pendingApk);

  // Only reached 1.1.0 -> still MUST stay awaiting_confirmation
  const partial = reconcilePendingUpdate(pendingApk, '1.1.0', '1.1.0-bbb', '2026-12-25T10:06:00.000Z');
  assert.equal(partial.confirmed, null);
  assert.ok(partial.stillPending);

  // Actually running 1.2.0 -> NOW confirmed!
  const confirmed = reconcilePendingUpdate(pendingApk, '1.2.0', '1.2.0-ccc', '2026-12-25T10:10:00.000Z');
  assert.equal(confirmed.stillPending, null);
  assert.equal(confirmed.confirmed?.version, '1.2.0');
  assert.equal(confirmed.confirmed?.channel, 'direct_apk');

  // Same-version web rebuild requires matching new targetBuildId
  const pendingWeb: PendingUpdateRecord = {
    targetVersion: '1.0.0',
    targetBuildId: '1.0.0-newbuild',
    initialVersion: '1.0.0',
    initialBuildId: '1.0.0-oldbuild',
    channel: 'web_pwa',
    startedAt: '2026-12-25T10:00:00.000Z',
    status: 'awaiting_confirmation',
  };
  assert.equal(reconcilePendingUpdate(pendingWeb, '1.0.0', '1.0.0-oldbuild').confirmed, null);
  assert.equal(reconcilePendingUpdate(pendingWeb, '1.0.0', '1.0.0-newbuild').confirmed?.version, '1.0.0');
});
