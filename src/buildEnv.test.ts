/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

test('babel.config.js inlines the EmailJS ids and leaves other env vars alone', () => {
  process.env.EMAILJS_SERVICE_ID = 'service_abc'; // set first: values from .env never override it
  const { transformSync } = require('@babel/core');
  const [inlineEnv] = require('../babel.config.js').plugins;
  const src = "const a = process.env.EMAILJS_SERVICE_ID; const b = process.env.EMAILJS_PUBLIC_KEY ?? ''; const c = process.env.NODE_ENV;";
  const out: string = transformSync(src, { babelrc: false, configFile: false, plugins: [inlineEnv] }).code;
  assert.match(out, /const a = "service_abc";/);
  assert.doesNotMatch(out, /process\.env\.EMAILJS/);
  assert.match(out, /const c = process\.env\.NODE_ENV;/);
});
