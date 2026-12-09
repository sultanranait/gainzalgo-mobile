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
  // babel.config.js inlines these values from .env, so changing one must not reuse cached transforms.
  cacheVersion: createHash('sha256')
    .update(Object.keys(process.env).filter((n) => /^(TWELVE_DATA|EMAILJS)_/.test(n)).sort().map((n) => `${n}=${process.env[n]}`).join('\n'))
    .digest('hex'),
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
