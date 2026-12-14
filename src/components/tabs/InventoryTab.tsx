import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  PackagePlus,
  Search,
  Share2,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useHousehold } from '../../context/HouseholdContext';
import { INVENTORY_CATEGORY_ORDER } from '../../data/householdItems';
import { CATEGORY_LABELS, getT } from '../../i18n/translations';
import { HouseholdItem, InventoryCategoryKey, ItemStatus } from '../../types/household';
import {
  buildShoppingListWhatsAppText,
  formatDisplayDate,
  formatINR,
  formatLoggedStamp,
} from '../../utils/format';

interface InventoryTabProps {
  initialSubTab?: 'all' | 'shopping';
}

const UNIT_OPTIONS = ['kg', 'g', 'L', 'ml', 'pcs', 'packet', 'dozen'];

export function InventoryTab({ initialSubTab = 'all' }: InventoryTabProps) {
  const {
    lang,
    household,
    inventory,
    updateItemStatus,
    markItemBought,
    addCustomItem,
    deleteCustomItem,
    showToast,
  } = useHousehold();
  const t = getT(lang);

  const [subTab, setSubTab] = useState<'all' | 'shopping'>(initialSubTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | InventoryCategoryKey>('all');
  const [visibleLimit, setVisibleLimit] = useState(60);

  const [detailItem, setDetailItem] = useState<HouseholdItem | null>(null);
  const [buyItem, setBuyItem] = useState<HouseholdItem | null>(null);
  const [buyQty, setBuyQty] = useState('1');
  const [buyUnit, setBuyUnit] = useState('kg');
  const [buyPrice, setBuyPrice] = useState('');
  const [savingBuy, setSavingBuy] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newEn, setNewEn] = useState('');
  const [newHi, setNewHi] = useState('');
  const [newCat, setNewCat] = useState<InventoryCategoryKey>('staples');
  const [newEmoji, setNewEmoji] = useState('📦');
  const [newUnit, setNewUnit] = useState('kg');
  const [savingCustom, setSavingCustom] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Keep open detail item synced with live Firestore updates
  const liveDetailItem = useMemo(() => {
    if (!detailItem) return null;
    return inventory.find((i) => i.id === detailItem.id) || detailItem;
  }, [detailItem, inventory]);

  const shoppingItems = useMemo(
    () =>
      inventory
        .filter((i) => i.status === 'out_of_stock' || i.status === 'low')
        .sort((a, b) => {
          if (a.status === b.status) return a.nameEn.localeCompare(b.nameEn);
          return a.status === 'out_of_stock' ? -1 : 1;
        }),
    [inventory]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.searchKeywords.includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.nameHi.toLowerCase().includes(q)
      );
    });
  }, [inventory, selectedCategory, searchQuery]);

  const openBuyModal = (item: HouseholdItem) => {
    setBuyItem(item);
    setBuyQty(item.lastBoughtQty > 0 ? String(item.lastBoughtQty) : '1');
    setBuyUnit(item.lastBoughtUnit || 'kg');
    setBuyPrice(item.lastBoughtPrice > 0 ? String(item.lastBoughtPrice) : '');
  };

  const handleConfirmBought = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyItem) return;
    setSavingBuy(true);
    try {
      await markItemBought(
        buyItem,
        Number(buyQty) || 1,
        buyUnit,
        Number(buyPrice) || 0
      );
      showToast(
        lang === 'hi'
          ? `${buyItem.nameHi} — उपलब्ध कर दिया गया!`
          : `${buyItem.nameEn} marked Available!`
      );
      setBuyItem(null);
    } finally {
      setSavingBuy(false);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEn.trim() && !newHi.trim()) return;
    setSavingCustom(true);
    try {
      await addCustomItem({
        nameEn: newEn.trim() || newHi.trim(),
        nameHi: newHi.trim() || newEn.trim(),
        category: newCat,
        emoji: newEmoji || '📦',
        defaultUnit: newUnit,
      });
      setNewEn('');
      setNewHi('');
      setNewEmoji('📦');
      setAddModalOpen(false);
      showToast(lang === 'hi' ? 'नया सामान जोड़ दिया गया' : 'Custom item added');
    } finally {
      setSavingCustom(false);
    }
  };

  const handleShareWhatsApp = () => {
    if (shoppingItems.length === 0) return;
    const text = buildShoppingListWhatsAppText(
      shoppingItems,
      household?.houseName || 'Apna Ghar'
    );
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(lang === 'hi' ? 'WhatsApp लिस्ट तैयार और कॉपी हो गई!' : 'Shopping list opened & copied!');
  };

  const handleCopyShoppingList = async () => {
    if (shoppingItems.length === 0) return;
    const text = buildShoppingListWhatsAppText(
      shoppingItems,
      household?.houseName || 'Apna Ghar'
    );
    try {
      await navigator.clipboard.writeText(text);
      showToast(t.copied);
    } catch {
      showToast(lang === 'hi' ? 'कॉपी नहीं हो सका' : 'Could not copy');
    }
  };

  const renderStatusButtons = (item: HouseholdItem) => {
    const statuses: Array<{ value: ItemStatus; label: string; activeCls: string }> = [
      {
        value: 'available',
        label: t.statusAvailable,
        activeCls: 'bg-[#1B6B46] text-white border-[#1B6B46]',
      },
      {
        value: 'low',
        label: t.statusLow,
        activeCls: 'bg-[#B45309] text-white border-[#B45309]',
      },
      {
        value: 'out_of_stock',
        label: t.statusOut,
        activeCls: 'bg-[#B91C1C] text-white border-[#B91C1C]',
      },
    ];

    return (
      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
        {statuses.map((st) => {
          const active = item.status === st.value;
          return (
            <button
              key={st.value}
              type="button"
              onClick={() => void updateItemStatus(item, st.value)}
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? st.activeCls
                  : 'bg-[#FBF8F3] text-[#63594D] border-[#E6DDD0] hover:bg-[#F4EFE6]'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Sub-tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#F4EFE6] rounded-2xl border border-[#E6DDD0] self-start">
          <button
            type="button"
            onClick={() => setSubTab('all')}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'all' ? 'bg-white text-[#1F1A14] shadow-xs' : 'text-[#63594D]'
            }`}
          >
            {t.invAllItems} ({inventory.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('shopping')}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'shopping' ? 'bg-white text-[#1F1A14] shadow-xs' : 'text-[#63594D]'
            }`}
          >
            {t.invShoppingList} ({shoppingItems.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="min-h-[46px] px-4 rounded-xl bg-[#C25E00] hover:bg-[#A44E00] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <PackagePlus className="w-4 h-4" />
          {t.addCustomItem}
        </button>
      </div>

      {subTab === 'all' ? (
        <div className="space-y-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-5 h-5 text-[#63594D] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleLimit(60);
              }}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[52px] pl-12 pr-11 rounded-2xl border border-[#E6DDD0] bg-white text-base text-[#1F1A14]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 text-[#63594D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 7 Category Filter Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setVisibleLimit(60);
              }}
              className={`min-h-[42px] px-3.5 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#1F1A14] text-white border-[#1F1A14]'
                  : 'bg-white text-[#63594D] border-[#E6DDD0] hover:bg-[#F4EFE6]'
              }`}
            >
              {t.allCategories}
            </button>
            {INVENTORY_CATEGORY_ORDER.map((cat) => {
              const info = CATEGORY_LABELS[cat];
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setVisibleLimit(80);
                  }}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#C25E00] text-white border-[#C25E00]'
                      : 'bg-white text-[#63594D] border-[#E6DDD0] hover:bg-[#F4EFE6]'
                  }`}
                >
                  {info.emoji} {lang === 'hi' ? info.hi : info.en}
                </button>
              );
            })}
          </div>

          {/* Items List */}
          <div className="bg-white border border-[#E6DDD0] rounded-2xl divide-y divide-[#F0E9DE] overflow-hidden">
            {filteredItems.slice(0, visibleLimit).map((item) => (
              <div
                key={item.id}
                onClick={() => setDetailItem(item)}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FBF8F3] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-[#FBF8F3] border border-[#E6DDD0] flex items-center justify-center text-xl shrink-0">
                    {item.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#1F1A14] truncate">
                      {lang === 'hi' ? item.nameHi : item.nameEn}
                    </p>
                    <p className="text-xs text-[#63594D] truncate">
                      {lang === 'hi' ? item.nameEn : item.nameHi}
                      {item.lastBoughtDate && (
                        <>
                          {' · '}
                          {t.lastBought}: {formatDisplayDate(item.lastBoughtDate, lang)}
                        </>
                      )}
                    </p>
                  </div>
                </div>
                {renderStatusButtons(item)}
              </div>
            ))}

            {filteredItems.length === 0 && (
              <div className="p-8 text-center text-sm text-[#63594D]">
                {lang === 'hi'
                  ? 'इस खोज से कोई सामान नहीं मिला। आप "+ नया सामान जोड़ें" से जोड़ सकते हैं।'
                  : 'No items matched your search. Use "+ Add Custom Item" to add it.'}
              </div>
            )}
          </div>

          {filteredItems.length > visibleLimit && (
            <button
              type="button"
              onClick={() => setVisibleLimit((v) => v + 80)}
              className="w-full min-h-[48px] rounded-xl border border-[#E6DDD0] bg-white hover:bg-[#F4EFE6] text-sm font-semibold text-[#1F1A14] cursor-pointer"
            >
              {lang === 'hi'
                ? `और सामान दिखाएँ (${filteredItems.length - visibleLimit} बाकी)`
                : `Show More Items (${filteredItems.length - visibleLimit} remaining)`}
            </button>
          )}
        </div>
      ) : (
        /* AUTO-LINKED SHOPPING LIST SUB-TAB */
        <div className="space-y-4">
          <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#1F1A14]">
                {t.invShoppingList} ({shoppingItems.length})
              </h2>
              <p className="text-sm text-[#63594D]">
                {lang === 'hi'
                  ? 'जो भी सामान "कम" या "खत्म" है, वह अपने आप यहाँ जुड़ जाता है।'
                  : 'All Low and Out of Stock items appear here automatically.'}
              </p>
            </div>
            {shoppingItems.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="min-h-[46px] px-4 rounded-xl bg-[#1B6B46] hover:bg-[#145537] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  {t.shareWhatsApp}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyShoppingList()}
                  className="min-h-[46px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] hover:bg-[#F4EFE6] text-sm font-semibold text-[#1F1A14] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  {t.copyList}
                </button>
              </div>
            )}
          </div>

          {shoppingItems.length === 0 ? (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-10 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#E8F5EE] text-[#1B6B46] mx-auto flex items-center justify-center">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <p className="text-base font-semibold text-[#1F1A14]">{t.shoppingEmpty}</p>
            </div>
          ) : (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl divide-y divide-[#F0E9DE] overflow-hidden">
              {shoppingItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div
                    onClick={() => setDetailItem(item)}
                    className="flex items-center gap-3 min-w-0 cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-xl bg-[#FBF8F3] border border-[#E6DDD0] flex items-center justify-center text-xl shrink-0">
                      {item.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#1F1A14] truncate">
                        {lang === 'hi' ? item.nameHi : item.nameEn}
                      </p>
                      <p className="text-xs text-[#63594D] mt-0.5">
                        <span
                          className={
                            item.status === 'out_of_stock'
                              ? 'font-bold text-[#B91C1C]'
                              : 'font-bold text-[#B45309]'
                          }
                        >
                          {item.status === 'out_of_stock' ? t.statusOut : t.statusLow}
                        </span>
                        {' · '}
                        {lang === 'hi' ? item.nameEn : item.nameHi}
                        {item.lastUpdatedBy && (
                          <>
                            {' · '}
                            {formatLoggedStamp(item.lastUpdatedBy, null, lang)}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openBuyModal(item)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1B6B46] hover:bg-[#145537] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <Check className="w-4 h-4" />
                    {t.markBought}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Item Detail Drawer / Sheet */}
      {liveDetailItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-5 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-[#FBF8F3] border border-[#E6DDD0] flex items-center justify-center text-2xl shrink-0">
                  {liveDetailItem.emoji}
                </span>
                <div>
                  <h3 className="text-lg font-bold text-[#1F1A14]">
                    {lang === 'hi' ? liveDetailItem.nameHi : liveDetailItem.nameEn}
                  </h3>
                  <p className="text-sm text-[#63594D]">
                    {lang === 'hi' ? liveDetailItem.nameEn : liveDetailItem.nameHi}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {renderStatusButtons(liveDetailItem)}
              <button
                type="button"
                onClick={() => {
                  const target = liveDetailItem;
                  setDetailItem(null);
                  openBuyModal(target);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
              >
                {t.markBought}
              </button>
            </div>

            <div className="rounded-2xl bg-[#FBF8F3] border border-[#E6DDD0] p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#63594D]">{t.lastBought}</span>
                <span className="font-semibold text-[#1F1A14]">
                  {liveDetailItem.lastBoughtDate
                    ? formatDisplayDate(liveDetailItem.lastBoughtDate, lang)
                    : t.neverBought}
                </span>
              </div>
              {liveDetailItem.lastBoughtQty > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#63594D]">{t.qtyLabel}</span>
                  <span className="font-semibold font-mono tabular-nums text-[#1F1A14]">
                    {liveDetailItem.lastBoughtQty} {liveDetailItem.lastBoughtUnit}
                  </span>
                </div>
              )}
              {liveDetailItem.lastBoughtPrice > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#63594D]">{t.amountLabel}</span>
                  <span className="font-semibold font-mono tabular-nums text-[#1B6B46]">
                    {formatINR(liveDetailItem.lastBoughtPrice)}
                  </span>
                </div>
              )}
              {liveDetailItem.lastUpdatedBy && (
                <p className="text-xs text-[#63594D] pt-1 border-t border-[#E6DDD0]">
                  {formatLoggedStamp(liveDetailItem.lastUpdatedBy, null, lang)}
                </p>
              )}
            </div>

            {/* Full Purchase History */}
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-[#1F1A14]">{t.purchaseHistory}</h4>
              {liveDetailItem.purchaseHistory && liveDetailItem.purchaseHistory.length > 0 ? (
                <div className="divide-y divide-[#F0E9DE] border border-[#E6DDD0] rounded-2xl overflow-hidden">
                  {liveDetailItem.purchaseHistory.map((log, i) => (
                    <div key={`${log.date}_${i}`} className="p-3.5 bg-white flex items-center justify-between text-sm">
                      <div>
                        <p className="font-semibold text-[#1F1A14]">
                          {formatDisplayDate(log.date, lang)} · {log.qty} {log.unit}
                        </p>
                        <p className="text-xs text-[#63594D]">
                          {formatLoggedStamp(log.loggedByName, log.loggedAtIso, lang)}
                        </p>
                      </div>
                      <span className="font-bold font-mono tabular-nums text-[#1F1A14]">
                        {log.price > 0 ? formatINR(log.price) : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#63594D]">{t.neverBought}</p>
              )}
            </div>

            {liveDetailItem.isCustom && (
              <button
                type="button"
                onClick={async () => {
                  await deleteCustomItem(liveDetailItem.id);
                  setDetailItem(null);
                  showToast(lang === 'hi' ? 'सामान हटा दिया गया' : 'Custom item removed');
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#F3C5C5] text-[#B91C1C] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {t.deleteCustom}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mark Bought Modal */}
      {buyItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleConfirmBought(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">
                {buyItem.emoji} {lang === 'hi' ? buyItem.nameHi : buyItem.nameEn}
              </h3>
              <button
                type="button"
                onClick={() => setBuyItem(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.qtyLabel}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={buyQty}
                  onChange={(e) => setBuyQty(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.unitLabel}</label>
                <select
                  value={buyUnit}
                  onChange={(e) => setBuyUnit(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.priceOptional}</label>
              <input
                type="number"
                step="any"
                min="0"
                value={buyPrice}
                onChange={(e) => setBuyPrice(e.target.value)}
                placeholder="0"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base font-mono"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setBuyItem(null)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={savingBuy}
                className="flex-1 min-h-[48px] rounded-xl bg-[#1B6B46] text-white text-sm font-semibold cursor-pointer"
              >
                {savingBuy ? '...' : t.savePurchase}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Custom Item Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleAddCustom(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.addCustomItem}</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.itemNameHi}</label>
              <input
                type="text"
                value={newHi}
                onChange={(e) => setNewHi(e.target.value)}
                placeholder="जैसे: मखाना"
                maxLength={120}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.itemNameEn}</label>
              <input
                type="text"
                value={newEn}
                onChange={(e) => setNewEn(e.target.value)}
                placeholder="e.g., Fox Nuts"
                maxLength={120}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.categoryLabel}</label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as InventoryCategoryKey)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-sm"
                >
                  {INVENTORY_CATEGORY_ORDER.map((c) => (
                    <option key={c} value={c}>
                      {lang === 'hi' ? CATEGORY_LABELS[c].hi : CATEGORY_LABELS[c].en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.unitLabel}</label>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-sm"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.emojiLabel}</label>
              <input
                type="text"
                value={newEmoji}
                onChange={(e) => setNewEmoji(e.target.value.slice(0, 4))}
                className="w-24 min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xl text-center"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={savingCustom || (!newEn.trim() && !newHi.trim())}
                className="flex-1 min-h-[48px] rounded-xl bg-[#C25E00] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {savingCustom ? '...' : t.saveItem}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
