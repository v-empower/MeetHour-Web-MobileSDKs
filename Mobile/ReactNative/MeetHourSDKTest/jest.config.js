module.exports = {
  preset: 'react-native',
  setupFiles: ['<rootDir>/jest.setup.js'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/__tests__/fakeApi.ts'],
  // Transform every react-native* and @react-native* package (the SDK, safe-area-context, the dropdown).
  transformIgnorePatterns: ['node_modules/(?!((jest-)?react-native[^/]*|@react-native[^/]*)/)'],
};
