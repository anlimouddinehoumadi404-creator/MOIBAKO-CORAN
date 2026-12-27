// Real compile-time version metadata injected by Vite from package.json
declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD_ID__: string | undefined;
declare const __APP_BUILD_TIME__: string | undefined;

export const CURRENT_APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
    ? __APP_VERSION__.trim()
    : '1.0.0';

export const CURRENT_BUILD_ID: string =
  typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.trim()
    ? __APP_BUILD_ID__.trim()
    : `${CURRENT_APP_VERSION}-local`;

export const CURRENT_BUILD_TIME: string =
  typeof __APP_BUILD_TIME__ === 'string' && __APP_BUILD_TIME__.trim()
    ? __APP_BUILD_TIME__.trim()
    : '';

export const DATA_SCHEMA_VERSION = 5;
export const UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes while visible
