// Signing in, up to Shopify's own page and back from it, with stand-ins for
// the page (expo-auth-session) and for Shopify's answers.

import { redirectSystemPath } from '@/app/+native-intent';
import { config } from '@/config';
import * as customer from '@/shopify/customer';
import { websiteSignInUrl, withEmail } from '@/shopify/sign-in';

const mockPrompt = jest.fn();
jest.mock('@/config', () => {
  const actual = jest.requireActual('@/config');
  return { ...actual, config: { ...actual.config, customerClientId: 'client-1' } };
});
let mockExpoGo = false;
jest.mock('@/lib/native', () => ({ isExpoGo: () => mockExpoGo }));
jest.mock('expo-auth-session', () => ({
  ResponseType: { Code: 'code' },
  makeRedirectUri: () => 'https://link.example/account',
  AuthRequest: class {
    codeVerifier = 'verifier';
    makeAuthUrlAsync = async () => 'https://shopify.example/authorize?client_id=client-1&state=s';
    promptAsync = mockPrompt;
  },
}));

const answers: Record<string, unknown> = {
  'openid-configuration': {
    authorization_endpoint: 'https://shopify.example/authorize',
    token_endpoint: 'https://shopify.example/token',
    end_session_endpoint: 'https://shopify.example/logout',
  },
  'customer-account-api': { graphql_api: 'https://shopify.example/graphql' },
  token: { access_token: 'access-1', refresh_token: 'refresh-1', id_token: 'id-1', expires_in: 3600 },
};
const asked: { url: string; init?: RequestInit }[] = [];

beforeEach(() => {
  mockPrompt.mockReset();
  mockExpoGo = false;
  asked.length = 0;
  globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    const key = Object.keys(answers).find((k) => String(url).includes(k));
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => (key ? answers[key] : {}) };
  }) as unknown as typeof fetch;
});

describe('coming back from Shopify', () => {
  it('is not a page: the router stays where it is', () => {
    const back = `shop.${config.shopId}.app://callback?code=abc&state=s`;
    expect(redirectSystemPath({ path: back, initial: false })).toBeNull();
    // The phone closed the app meanwhile: start at the beginning.
    expect(redirectSystemPath({ path: back, initial: true })).toBe('/');
  });

  it('leaves every other address alone', () => {
    for (const path of ['/products/truffle-honey', 'blisfarms://products/truffle-honey', 'https://blisfarms.com/cart', '']) {
      expect(redirectSystemPath({ path, initial: false })).toBe(path);
    }
  });
});

describe('the email typed in the app', () => {
  it('goes along, so Shopify asks for the code and not for the email again', () => {
    expect(withEmail('https://x.example/a?b=1', 'a+b@c.com')).toBe('https://x.example/a?b=1&login_hint=a%2Bb%40c.com&login_hint_mode=submit');
    expect(withEmail('https://x.example/a', undefined)).toBe('https://x.example/a');
    expect(websiteSignInUrl()).toBe('https://blisfarms.com/customer_authentication/login?return_to=%2Fpages%2Faccount');
  });
});

describe('signing in', () => {
  it('opens the page in the same breath as the tap, once it was got ready', async () => {
    mockPrompt.mockResolvedValue({ type: 'success', params: { code: 'code-1' } });
    await customer.prepareSignIn();
    const signing = customer.signIn('dana@example.com');
    // Before anything is waited for, or a browser would block the window.
    expect(mockPrompt).toHaveBeenCalledTimes(1);
    expect(mockPrompt.mock.calls[0][1]).toEqual({
      url: 'https://shopify.example/authorize?client_id=client-1&state=s&login_hint=dana%40example.com&login_hint_mode=submit',
      preferEphemeralSession: true,
    });
    await expect(signing).resolves.toMatchObject({ accessToken: 'access-1', refreshToken: 'refresh-1', idToken: 'id-1' });
    const body = String(asked.find((a) => a.url.includes('token'))?.init?.body);
    expect(body).toContain('code=code-1');
    expect(body).toContain('code_verifier=verifier');
  });

  it('works without having been got ready, too', async () => {
    mockPrompt.mockResolvedValue({ type: 'cancel' });
    await expect(customer.signIn()).resolves.toBeNull();
    expect(mockPrompt).toHaveBeenCalledTimes(1);
  });

  it('says what to do when the browser blocks the window', async () => {
    mockPrompt.mockRejectedValue(Object.assign(new Error('blocked'), { code: 'ERR_WEB_BROWSER_BLOCKED' }));
    await expect(customer.signIn()).rejects.toThrow('Your browser blocked the sign-in window. Allow pop-ups for this page, then try again.');
  });

  it('takes "no" on Shopify\'s page as closing it, and anything else as a failure', async () => {
    mockPrompt.mockResolvedValue({ type: 'error', error: { code: 'access_denied' }, params: {} });
    await expect(customer.signIn()).resolves.toBeNull();
    mockPrompt.mockResolvedValue({ type: 'error', error: { code: 'server_error' }, params: {} });
    await expect(customer.signIn()).rejects.toThrow("We couldn't sign you in. Please try again.");
  });
});

describe('signing out', () => {
  it('ends the session at Shopify without opening a page', async () => {
    await customer.signOut({ accessToken: 'a', refreshToken: null, idToken: 'id-1', expiresAt: 0 });
    expect(asked.some((a) => a.url === 'https://shopify.example/logout?id_token_hint=id-1')).toBe(true);
    expect(mockPrompt).not.toHaveBeenCalled();
  });
});

describe('where signing in happens', () => {
  it('in the app; on the website only in Expo Go on Android', () => {
    // (These tests run as an iPhone.)
    expect(customer.signInWay()).toBe('app');
    mockExpoGo = true;
    expect(customer.signInWay()).toBe('app');
  });
});
