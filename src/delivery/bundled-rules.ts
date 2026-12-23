// The delivery rules shipped inside the app: what the Blis Delivery app
// published on 23 December 2026 (shop metafield blis_delivery.rules), used
// until today's can be read (see rules.ts). When the days, cut-offs, closed
// days or ZIP codes change, change them here too.

import type { Rules } from './types';

export const BUNDLED_RULES: Rules = {
  source: 'bundled',
  timezone: 'America/New_York',
  slots: [
    {
      day: 'wednesday',
      type: 'delivery',
      location: '',
      details: '',
      cutoffDay: 'sunday',
      cutoffHour: 12,
      ownCutoffDay: 'sunday',
      ownCutoffHour: 12,
      areas: [
        'Boca Raton',
        'Delray Beach',
        'Boynton Beach',
        'Lake Worth / Lantana / Greenacres',
        'West Palm Beach'
      ],
      times: [
        '9am – 12pm',
        '12pm – 3pm',
        '3pm – 6pm'
      ]
    },
    {
      day: 'friday',
      type: 'delivery',
      location: '',
      details: '',
      cutoffDay: 'tuesday',
      cutoffHour: 12,
      ownCutoffDay: 'wednesday',
      ownCutoffHour: 12,
      areas: [
        'Boca Raton',
        'Delray Beach',
        'Boynton Beach',
        'Lake Worth / Lantana / Greenacres',
        'West Palm Beach',
        'Wellington'
      ],
      times: [
        '9am – 12pm',
        '12pm – 3pm',
        '3pm – 6pm'
      ]
    },
    {
      day: 'sunday',
      type: 'delivery',
      location: '',
      details: '',
      cutoffDay: 'thursday',
      cutoffHour: 12,
      ownCutoffDay: 'friday',
      ownCutoffHour: 12,
      areas: [
        'Boca Raton',
        'Delray Beach',
        'Boynton Beach',
        'Lake Worth / Lantana / Greenacres',
        'West Palm Beach',
        'Wellington',
        'Royal Palm Beach / Loxahatchee / Westlake / The Acreage',
        'North Broward'
      ],
      times: [
        '9am – 12pm',
        '12pm – 3pm',
        '3pm – 6pm'
      ]
    },
    {
      day: 'saturday',
      type: 'pickup',
      location: 'Swank Farmers Market',
      locationId: 'a8fed165-3760-4795-ab00-bce4bb0f1ad2',
      details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves, 33470',
      // Where the pin goes: taken from a public listing of this address, not
      // yet checked on the spot. `npm run doctor` prints a link to look at it.
      latitude: 26.737397,
      longitude: -80.268631,
      cutoffDay: 'thursday',
      cutoffHour: 12,
      areas: [],
      times: []
    }
  ],
  zips: {
    '33060': 'North Broward',
    '33062': 'North Broward',
    '33064': 'North Broward',
    '33308': 'North Broward',
    '33334': 'North Broward',
    '33441': 'North Broward',
    '33401': 'West Palm Beach',
    '33405': 'West Palm Beach',
    '33407': 'West Palm Beach',
    '33409': 'West Palm Beach',
    '33411': 'Royal Palm Beach / Loxahatchee / Westlake / The Acreage',
    '33414': 'Wellington',
    '33417': 'West Palm Beach',
    '33426': 'Boynton Beach',
    '33428': 'Boca Raton',
    '33431': 'Boca Raton',
    '33432': 'Boca Raton',
    '33433': 'Boca Raton',
    '33434': 'Boca Raton',
    '33435': 'Boynton Beach',
    '33436': 'Boynton Beach',
    '33437': 'Boynton Beach',
    '33444': 'Delray Beach',
    '33445': 'Delray Beach',
    '33446': 'Delray Beach',
    '33449': 'Wellington',
    '33460': 'Lake Worth / Lantana / Greenacres',
    '33461': 'Lake Worth / Lantana / Greenacres',
    '33462': 'Lake Worth / Lantana / Greenacres',
    '33463': 'Lake Worth / Lantana / Greenacres',
    '33467': 'Lake Worth / Lantana / Greenacres',
    '33470': 'Royal Palm Beach / Loxahatchee / Westlake / The Acreage',
    '33472': 'Boynton Beach',
    '33473': 'Boynton Beach',
    '33480': 'West Palm Beach',
    '33483': 'Delray Beach',
    '33484': 'Delray Beach',
    '33486': 'Boca Raton',
    '33487': 'Boca Raton',
    '33496': 'Boca Raton',
    '33498': 'Boca Raton'
  },
  blackouts: [
    { start: '2026-12-25', end: '2026-12-25', method: null },
    { start: '2027-01-01', end: '2027-01-01', method: null }
  ],
  dayTagPrefix: 'delivery-day:',
  ownCutoffMatch: 'Beef'
};
