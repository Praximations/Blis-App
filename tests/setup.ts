// The phone's storage, in memory, for tests.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Arrival alerts need a real build of the app (as in Expo Go, they are off
// here); the tests that are about them turn them on with a stand-in phone.
jest.mock('@/arrival/native', () => ({ ...jest.requireActual('@/arrival/native'), arrivalBuilt: () => false }));
