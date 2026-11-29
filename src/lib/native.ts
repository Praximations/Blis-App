// What this build of the app has. The same code runs in Expo Go (which only
// has the native parts Expo ships in it), in a real build and in a browser;
// features that need more than is there switch themselves off.

import { requireOptionalNativeModule } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/** Running inside the Expo Go app rather than a build of this app. */
export const isExpoGo = () => Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Is this native module built into the app? */
export const hasNativeModule = (name: string) => Platform.OS !== 'web' && !!requireOptionalNativeModule(name);

/** The phone's iOS version (17, 18…); 0 elsewhere. */
export const iosVersion = () => (Platform.OS === 'ios' ? Number.parseInt(String(Platform.Version), 10) || 0 : 0);
