const { getDefaultConfig } = require('expo/metro-config');

/**
 * Expo Metro configuration.
 *
 * NOTE: must export a plain object (not a Promise) so Expo CLI can merge it.
 * `wasm` is required as an asset so `expo-sqlite`'s web worker can resolve
 * `wa-sqlite.wasm` when bundling for web / API routes.
 */
const config = getDefaultConfig(__dirname);

if (!config.resolver.assetExts.includes('wasm')) {
  config.resolver.assetExts.push('wasm');
}

module.exports = config;
