/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import {
  Archive,
  Calculator,
  Check,
  Copy,
  Home,
  Languages,
  Package,
  Receipt,
  Settings,
} from 'lucide-react';
import { AuthAndHouseholdGate } from './components/AuthAndHouseholdGate';
import { DedicationSplash } from './components/DedicationSplash';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FamilySettingsModal } from './components/FamilySettingsModal';
import {
  PastDayConfirmModal,
  PastDayConfirmRequest,
} from './components/PastDayConfirmModal';
import { BillsRentDebtTab } from './components/tabs/BillsRentDebtTab';
import { CalculatorsTab } from './components/tabs/CalculatorsTab';
import { HistoryTab } from './components/tabs/HistoryTab';
import { HomeTab } from './components/tabs/HomeTab';
import { InventoryTab } from './components/tabs/InventoryTab';
import { HouseholdProvider, useHousehold } from './context/HouseholdContext';
import { getT } from './i18n/translations';
import { NavTab } from './types/household';

function ApnaGharShell() {
  const {
    lang,
    toggleLang,
    authReady,
    user,
    profile,
    profileLoading,
    household,
    toast,
    showToast,
  } = useHousehold();
  const t = getT(lang);

  const [splashDone, setSplashDone] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [inventorySubTab, setInventorySubTab] = useState<'all' | 'shopping'>('all');
  const [calcSubTab, setCalcSubTab] = useState<'rate' | 'milk'>('rate');
  const [billsSubTab, setBillsSubTab] = useState<'bills' | 'rent' | 'debt'>('bills');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [pastDayReq, setPastDayReq] = useState<PastDayConfirmRequest | null>(null);

  const handleFinishSplash = useCallback(() => {
    setSplashDone(true);
  }, []);

  const handleNavigate = useCallback((tab: NavTab, subTarget?: string) => {
    setActiveTab(tab);
    if (tab === 'inventory') {
      setInventorySubTab(subTarget === 'shopping' ? 'shopping' : 'all');
    } else if (tab === 'calculators') {
      setCalcSubTab(subTarget === 'milk' ? 'milk' : 'rate');
    } else if (tab === 'bills') {
      if (subTarget === 'rent' || subTarget === 'debt') {
        setBillsSubTab(subTarget);
      } else {
        setBillsSubTab('bills');
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleCopyCode = async () => {
    if (!household?.familyCode) return;
    try {
      await navigator.clipboard.writeText(household.familyCode);
      setCopiedCode(true);
      showToast(t.copied);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`${t.familyCode}: ${household.familyCode}`);
    }
  };

  if (!splashDone) {
    return <DedicationSplash onFinish={handleFinishSplash} />;
  }

  if (!authReady || (user && profileLoading)) {
    return (
      <div className="min-h-screen bg-[#FBF8F3] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF3E2] text-[#C25E00] mx-auto flex items-center justify-center">
            <Home className="w-6 h-6 animate-pulse" />
          </div>
          <p className="text-sm font-semibold text-[#63594D]">
            {lang === 'hi' ? 'अपना घर लोड हो रहा है...' : 'Loading Apna Ghar...'}
          </p>
        </div>
      </div>
    );
  }

  if (!user || !profile?.familyCode) {
    return <AuthAndHouseholdGate />;
  }

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'inventory', label: t.navInventory, icon: Package },
    { id: 'calculators', label: t.navCalculators, icon: Calculator },
    { id: 'bills', label: t.navBills, icon: Receipt },
    { id: 'history', label: t.navHistory, icon: Archive },
  ];

  return (
    <div className="min-h-screen bg-[#FBF8F3] text-[#1F1A14] flex">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#E6DDD0] p-5 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-xl bg-[#C25E00] text-white flex items-center justify-center shrink-0">
              <Home className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-lg font-bold text-[#1F1A14] truncate">{t.appName}</p>
              <p className="text-xs text-[#63594D] truncate">{household?.houseName || t.appSub}</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full min-h-[48px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FEF3E2] text-[#C25E00]'
                      : 'text-[#63594D] hover:bg-[#FBF8F3] hover:text-[#1F1A14]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Desktop Family Code Card */}
        {household && (
          <div className="rounded-2xl bg-[#FBF8F3] border border-[#E6DDD0] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#63594D]">{t.familyCode}</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="text-xs font-semibold text-[#C25E00] hover:underline cursor-pointer"
              >
                {t.settings}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-mono font-bold tracking-widest text-[#1F1A14] tabular-nums">
                {household.familyCode}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="min-h-[36px] px-2.5 rounded-lg bg-white border border-[#E6DDD0] text-xs font-semibold text-[#1F1A14] hover:bg-[#F4EFE6] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? t.copied : t.copyCode}
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top App Bar (Compact 56px mobile, 64px desktop) */}
        <header className="no-print sticky top-0 z-30 h-14 sm:h-16 bg-white/95 backdrop-blur-md border-b border-[#E6DDD0]">
          <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* Left: Brand on mobile, Active Tab title on desktop */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#C25E00] text-white flex items-center justify-center lg:hidden shrink-0">
                <Home className="w-4 h-4" />
              </div>
              <span className="text-base sm:text-lg font-bold text-[#1F1A14] truncate whitespace-nowrap">
                <span className="lg:hidden">{t.appName}</span>
                <span className="hidden lg:inline">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </span>
              </span>
            </div>

            {/* Right: Family Code Quick Copy (mobile) + Persistent 1-tap Language Switch + Settings */}
            <div className="flex items-center gap-2 shrink-0">
              {household && (
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="lg:hidden min-h-[40px] px-2.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xs font-mono font-bold text-[#1F1A14] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  title={t.copyCode}
                >
                  {household.familyCode}
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-[#1B6B46]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#C25E00]" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={toggleLang}
                className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl border border-[#E6DDD0] bg-[#FEF3E2] hover:bg-[#FCE4BF] text-xs sm:text-sm font-bold text-[#9A4A00] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Languages className="w-4 h-4 shrink-0" />
                {t.switchLang}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl border border-[#E6DDD0] bg-white hover:bg-[#F4EFE6] text-[#1F1A14] flex items-center justify-center cursor-pointer"
                aria-label={t.settings}
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10">
          {activeTab === 'home' && (
            <HomeTab
              onNavigate={handleNavigate}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
          {activeTab === 'inventory' && <InventoryTab initialSubTab={inventorySubTab} />}
          {activeTab === 'calculators' && (
            <CalculatorsTab
              initialSubTab={calcSubTab}
              onRequestPastDayConfirm={setPastDayReq}
            />
          )}
          {activeTab === 'bills' && (
            <BillsRentDebtTab
              initialSubTab={billsSubTab}
              onRequestPastDayConfirm={setPastDayReq}
            />
          )}
          {activeTab === 'history' && (
            <HistoryTab onRequestPastDayConfirm={setPastDayReq} />
          )}
        </main>
      </div>

      {/* Mobile 5-Tab Bottom Navigation Bar */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6DDD0] pb-safe">
        <div className="grid grid-cols-5 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-1 cursor-pointer transition-colors ${
                  active ? 'text-[#C25E00]' : 'text-[#63594D]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Toast */}
      <FamilySettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <PastDayConfirmModal request={pastDayReq} onClose={() => setPastDayReq(null)} />

      {toast && (
        <div className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-[#1F1A14] text-white text-sm font-semibold shadow-lg whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HouseholdProvider>
        <ApnaGharShell />
      </HouseholdProvider>
    </ErrorBoundary>
  );
}
