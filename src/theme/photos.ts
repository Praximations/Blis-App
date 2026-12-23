// The website's own photos of each part of the shop (Blis repo, assets/),
// shipped in the app so the Shop tab looks like the website without waiting
// for the network.

const bakery = require('@/assets/images/categories/category-bakery.webp');
const oliveOil = require('@/assets/images/categories/category-olive-oil.webp');
const meats = require('@/assets/images/categories/category-meats.webp');
const seafood = require('@/assets/images/categories/category-seafood.webp');
const dairy = require('@/assets/images/categories/category-dairy.jpg');
const eggs = require('@/assets/images/categories/category-eggs.webp');
const honey = require('@/assets/images/categories/category-honey.webp');
const coffeeTea = require('@/assets/images/categories/category-coffee-tea.webp');
const blackGarlic = require('@/assets/images/categories/category-black-garlic.webp');
const preparedFoods = require('@/assets/images/categories/category-prepared-foods.webp');
const catering = require('@/assets/images/categories/category-catering.webp');

const PHOTOS: Record<string, number> = {
  bakery,
  'breads-bakery': bakery,
  'olive-oil-vinegar': oliveOil,
  'olive-oil': oliveOil,
  'meats-seafood': meats,
  meats,
  seafood,
  'dairy-eggs': dairy,
  'milk-butter': dairy,
  eggs,
  pantry: honey,
  honey,
  'coffee-tea': coffeeTea,
  'black-garlic': blackGarlic,
  'prepared-foods': preparedFoods,
  catering,
};

/** The bundled photo of a section, if there is one. */
export const sectionPhoto = (handle: string): number | null => PHOTOS[handle] ?? null;

// The photos at the top of the website's homepage, "the Blis table", one a
// day in the same order (Blis repo, templates/index.json: the hero's
// portrait_image). They live in the shop's Files, where they can be renamed
// or deleted; `npm run doctor` checks them, and Home then shows homeTable.
export const HOME_TABLES = [
  'blis-table-week-grove-portrait.webp',
  'blis-table-week-terrace-portrait.webp',
  'blis-table-week-harbor-portrait.webp',
  'blis-table-week-farmhouse-portrait.webp',
  'blis-table-week-headland-portrait.webp',
  'blis-table-week-glasshouse-portrait.webp',
  'blis-table-week-bakehouse-portrait.webp',
];
/** The first of them, shipped in the app: for when the day's own can't be shown. */
export const homeTable = require('@/assets/images/home-table.webp') as number;

export const logoHorizontal = require('@/assets/images/logo-horizontal.png') as number;
export const logoStacked = require('@/assets/images/logo-stacked.png') as number;
// The sign-in page's foot, as on the website's sign-in pop-up
// (snippets/sign-in-dialog.liquid): the paper's wavy edge with its gold
// line, and the two drawings, a small sun and the window on the sea.
export const signInWave = require('@/assets/images/sign-in-wave.png') as number;
export const signInSun = require('@/assets/images/sign-in-sun.png') as number;
export const signInWindow = require('@/assets/images/sign-in-window.png') as number;
