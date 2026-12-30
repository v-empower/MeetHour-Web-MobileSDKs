// ESLint 9 flat config: React Native's own flat config.
const reactNative = require('@react-native/eslint-config/flat');

module.exports = [
  {ignores: ['node_modules/', 'android/', 'ios/', 'vendor/', 'coverage/']},
  ...(Array.isArray(reactNative) ? reactNative : [reactNative]),
  {
    files: ['jest.setup.js', '__tests__/**', 'e2e/**'],
    languageOptions: {globals: {jest: 'readonly', describe: 'readonly', it: 'readonly', test: 'readonly', expect: 'readonly', beforeAll: 'readonly', afterAll: 'readonly', beforeEach: 'readonly', afterEach: 'readonly'}},
  },
];
