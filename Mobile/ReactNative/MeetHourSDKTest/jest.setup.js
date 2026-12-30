/* Mocks for native modules the screens import. The Meet Hour API and token backend are faked in each test. */
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  const storage = {
    getItem: async key => (store.has(key) ? store.get(key) : null),
    setItem: async (key, value) => {
      store.set(key, value);
    },
    removeItem: async key => {
      store.delete(key);
    },
    clear: async () => store.clear(),
  };
  return {__esModule: true, default: storage};
});
jest.mock('react-native-localize', () => ({getTimeZone: () => 'UTC'}));
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// File picking needs the native document picker: tests set what pickFile / readText return.
jest.mock('./src/services/files', () => ({
  pickFile: jest.fn(async () => null),
  readText: jest.fn(async () => ''),
  mimeOf: () => undefined,
}));
// The app runs with React Native's FormData, which takes {uri, name, type} file parts; Jest would use Node's.
// eslint-disable-next-line @react-native/no-deep-imports
global.FormData = require('react-native/Libraries/Network/FormData').default;
