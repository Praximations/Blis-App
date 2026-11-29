// Where the app starts.
//
// The order matters: the car's timers first (they do nothing unless a car
// switch is on), then the app itself, then the car's screen, which is
// registered here rather than in a screen because a car can open the app
// while the phone stays locked. See docs/CAR.md.

import './src/car/timers';
import 'expo-router/entry';

import { startCar } from './src/car';

startCar();
