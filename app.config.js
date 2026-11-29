// What app.json can't say on its own.
//
// Sign-in: Shopify sends a customer back to shop.<shop id>.app://callback,
// so the app must answer to that address. It is built here from the same
// shop id the code uses (EXPO_PUBLIC_SHOPIFY_SHOP_ID), so the two can't
// drift apart.
//
// The car screen: when Android Auto or CarPlay is switched on
// (scripts/lib/car.cjs), plugins/with-car.js adds what the native app needs
// for it. With both off, nothing here changes the app.

const { carSettings } = require('./scripts/lib/car.cjs');

const DEFAULT_SHOP_ID = '95581405551';

module.exports = ({ config }) => {
  const shopId = (process.env.EXPO_PUBLIC_SHOPIFY_SHOP_ID || DEFAULT_SHOP_ID).trim();
  const app = { ...config, scheme: ['blisfarms', `shop.${shopId}.app`] };

  const car = carSettings();
  if (car.problems.length) throw new Error(`Car screen settings (.env):\n  ${car.problems.join('\n  ')}`);
  if (!car.androidAuto && !car.carPlay) return app;
  return {
    ...app,
    plugins: [...(app.plugins ?? []), ['./plugins/with-car', { androidAuto: car.androidAuto, carPlay: car.carPlay }]],
  };
};
