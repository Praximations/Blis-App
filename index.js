// Where the app starts.
//
// The order matters: the car's timers first (they do nothing unless a car
// switch is on), then the app itself, then the two things the phone can
// start the app for while its screens stay closed: the arrival alert for a
// pickup order (the phone crossing into the pickup place) and the car's
// screen. Both are registered here rather than in a screen for that reason.
// See docs/SETUP.md (arrival alerts) and docs/CAR.md.

import './src/car/timers';
import 'expo-router/entry';
import './src/arrival/task';

import { startCar } from './src/car';

startCar();
