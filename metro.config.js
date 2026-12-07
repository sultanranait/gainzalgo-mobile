const path = require('node:path');
const { createHash } = require('node:crypto');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {}

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  // babel.config.js inlines the key from .env, so a new key must not reuse cached transforms.
  cacheVersion: createHash('sha256').update(process.env.TWELVE_DATA_API_KEY ?? '').digest('hex'),
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
