// What the live delivery app's answers are taken to mean.

import { fetchAvailability, placeHold } from '@/delivery/app';

const answer = (status: number, body: unknown, type = 'application/json') => {
  globalThis.fetch = jest.fn(async () => ({
    ok: status < 400,
    status,
    headers: new Headers({ 'content-type': type }),
    json: async () => body,
  })) as unknown as typeof fetch;
};
const hold = { method: 'DELIVERY' as const, date: '2026-12-27', zip: '33432', lines: '1:2:1' };

it('holds a day, or says why not', async () => {
  answer(200, { token: 'hold-1' });
  await expect(placeHold(hold)).resolves.toEqual({ ok: true, token: 'hold-1' });
  // The app asks for a time window; the shop books the day only.
  answer(409, { error: 'slot_unavailable' });
  await expect(placeHold(hold)).resolves.toEqual({ ok: false, reason: 'no-window' });
  for (const error of ['full', 'date_unavailable']) {
    answer(409, { error });
    await expect(placeHold(hold)).resolves.toEqual({ ok: false, reason: 'full' });
  }
  answer(422, { error: 'out_of_area' });
  await expect(placeHold(hold)).resolves.toEqual({ ok: false, reason: 'gone' });
  answer(500, null, 'text/html');
  await expect(placeHold(hold)).resolves.toEqual({ ok: false, reason: 'unreachable' });
});

it('reads an answer about the basket, and nothing from a page that is not one', async () => {
  answer(200, { methods: ['DELIVERY', 'PICKUP'], localOnly: ['2'], delivery: null, pickup: null });
  await expect(fetchAvailability({ zip: '33432' }, '1:2:1')).resolves.toMatchObject({ localOnly: ['2'] });
  answer(404, null, 'text/html');
  await expect(fetchAvailability({ zip: '33432' }, '1:2:1')).resolves.toBeNull();
});
