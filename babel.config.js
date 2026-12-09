const path = require('node:path');

// Keys and ids are read from .env and inlined into the bundle at build time (see README).
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {} // no .env: the app starts and explains how to add a key

// process.env.TWELVE_DATA_* and process.env.EMAILJS_* (metro.config.js keys its cache on the same names)
const INLINED = /^(TWELVE_DATA|EMAILJS)_\w+$/;

const inlineEnv = ({ types: t }) => ({
  visitor: {
    MemberExpression(p) {
      const name = p.node.property.name;
      if (!p.node.computed && INLINED.test(name) && p.get('object').matchesPattern('process.env')) {
        p.replaceWith(t.stringLiteral(process.env[name] ?? ''));
      }
    },
  },
});

module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [inlineEnv],
};
