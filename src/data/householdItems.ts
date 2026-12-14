import { HouseholdItem, InventoryCategoryKey } from '../types/household';
import { FOOD_CATALOG_TUPLES } from './catalogFoodItems';
import { HOME_CATALOG_TUPLES } from './catalogHomeItems';

export const INVENTORY_CATEGORY_ORDER: InventoryCategoryKey[] = [
  'staples',
  'oils_dairy',
  'masalas',
  'vegetables_fruits',
  'utensils',
  'cleaning',
  'bath_care',
];

const ALL_RAW_TUPLES = [...FOOD_CATALOG_TUPLES, ...HOME_CATALOG_TUPLES];

export const INITIAL_HOUSEHOLD_ITEMS: HouseholdItem[] = ALL_RAW_TUPLES.map(
  ([id, category, nameEn, nameHi, searchKeywords, emoji, defaultUnit]) => ({
    id,
    nameEn,
    nameHi,
    searchKeywords: `${nameEn} ${nameHi} ${searchKeywords}`.toLowerCase(),
    category,
    emoji,
    status: 'available',
    lastBoughtDate: '',
    lastBoughtQty: 0,
    lastBoughtUnit: defaultUnit,
    lastBoughtPrice: 0,
    lastUpdatedBy: '',
    purchaseHistory: [],
    isCustom: false,
    image: null,
  })
);
