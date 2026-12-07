const path = require('node:path');

// The Twelve Data key is read from .env and inlined into the bundle at build time (see README).
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {} // no .env: the app starts and explains how to add a key

const inlineApiKey = ({ types: t }) => ({
  visitor: {
    MemberExpression(p) {
      if (p.matchesPattern('process.env.TWELVE_DATA_API_KEY')) {
        p.replaceWith(t.stringLiteral(process.env.TWELVE_DATA_API_KEY ?? ''));
      }
    },
  },
});

module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [inlineApiKey],
};
