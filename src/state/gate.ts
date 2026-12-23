// Does the app open on the sign-in page? Decided here, in one place.

import { config, type SignInFirst } from '@/config';
import { signInWay } from '@/shopify/customer';

import { useAuth, type AuthState } from './auth';

/** loading: not known yet (the phone's saved session is being read). */
export type Gate = 'loading' | 'welcome' | 'open';

export interface GateSetup {
  mode: SignInFirst;
  /** 'website': the app can't tell who signed in, so it can't insist on it. */
  way: 'app' | 'website';
  /** Running from the developer's computer (Expo Go), not a build for customers. */
  dev: boolean;
}

const setup = (): GateSetup => ({ mode: config.signInFirst, way: signInWay(), dev: __DEV__ });

export function gateFor(auth: Pick<AuthState, 'ready' | 'session' | 'guest'>, gate: GateSetup = setup()): Gate {
  if (gate.mode === 'off') return 'open';
  if (!auth.ready) return 'loading';
  return auth.session || auth.guest ? 'open' : 'welcome';
}

/**
 * May someone come in without signing in?
 *   'choice'       yes, it is offered to everyone ("Look around first"):
 *                  where sign-in is optional, and wherever it happens on the
 *                  website, so that nobody is ever locked out;
 *   'development'  only as a way in while developing;
 *   false          no.
 */
export function skipFor(gate: GateSetup = setup()): 'choice' | 'development' | false {
  if (gate.mode !== 'required' || gate.way === 'website') return 'choice';
  return gate.dev ? 'development' : false;
}

export function useGate(): Gate {
  const auth = useAuth();
  return gateFor(auth);
}
