/* eslint-env jest */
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
