import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const caniEmailJson = require('../data/caniemail.json');
