import React, { useState } from 'react';
import { Home, KeyRound, Languages, LogOut, PlusCircle, Users } from 'lucide-react';
import { useHousehold } from '../context/HouseholdContext';
import { getT } from '../i18n/translations';

export function AuthAndHouseholdGate() {
  const {
    lang,
    toggleLang,
    user,
    signInWithGoogle,
    signOutUser,
    createHouse,
    joinHouse,
    showToast,
  } = useHousehold();
  const t = getT(lang);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose');
  const [houseName, setHouseName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(
          lang === 'hi'
            ? 'Google साइन-इन पूरा नहीं हो सका। कृपया दोबारा प्रयास करें।'
            : 'Google Sign-In could not complete. Please try again.'
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateHouse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      const code = await createHouse(houseName);
      showToast(
        lang === 'hi'
          ? `नया घर बन गया! परिवार कोड: ${code}`
          : `Household created! Family Code: ${code}`
      );
    } catch {
      setFormError(
        lang === 'hi'
          ? 'घर बनाने में समस्या आई। कृपया पुनः प्रयास करें।'
          : 'Could not create household. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinHouse = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setFormError(t.invalidCode);
      return;
    }
    setSubmitting(true);
    setFormError('');
    const res = await joinHouse(cleaned);
    setSubmitting(false);
    if (!res.ok) {
      setFormError(res.error === 'invalid' ? t.invalidCode : t.codeNotFound);
    } else {
      showToast(
        lang === 'hi' ? 'परिवार के घर से सफलतापूर्वक जुड़ गए!' : 'Joined household successfully!'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF8F3] flex flex-col">
      <header className="w-full border-b border-[#E6DDD0] bg-white/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#C25E00] text-white flex items-center justify-center">
              <Home className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold text-[#1F1A14] whitespace-nowrap">
              {t.appName}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="min-h-[44px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-sm font-semibold text-[#1F1A14] hover:bg-[#F4EFE6] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Languages className="w-4 h-4 text-[#C25E00]" />
              {t.switchLang}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#63594D] hover:bg-[#F4EFE6] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">{t.signOut}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        {!user ? (
          <div className="max-w-lg w-full bg-white border border-[#E6DDD0] rounded-3xl p-6 sm:p-10 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-[#FEF3E2] text-[#C25E00] mx-auto flex items-center justify-center">
              <Home className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1F1A14] [text-wrap:balance]">
                {t.signInTitle}
              </h1>
              <p className="text-base text-[#63594D] leading-relaxed">{t.signInDesc}</p>
            </div>

            {authError && (
              <p className="text-sm font-medium text-[#B91C1C] bg-[#FDECEC] rounded-xl px-4 py-3">
                {authError}
              </p>
            )}

            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleGoogleLogin()}
              className="w-full min-h-[54px] rounded-2xl bg-[#C25E00] hover:bg-[#A44E00] disabled:opacity-60 text-white text-base font-semibold px-6 py-3.5 transition-colors flex items-center justify-center gap-3 cursor-pointer"
            >
              <svg className="w-5 h-5 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              {authBusy ? t.signingIn : t.signInGoogle}
            </button>

            <p className="text-xs text-[#63594D]">
              {lang === 'hi'
                ? 'आपका पूरा परिवार एक ही 6 अंकों के कोड से लाइव जुड़ा रहेगा।'
                : 'Your entire family syncs live using one shared 6-digit Family Code.'}
            </p>
          </div>
        ) : (
          <div className="max-w-2xl w-full space-y-6">
            <div className="text-center space-y-2">
              <p className="text-sm font-semibold text-[#C25E00]">
                {t.homeGreeting}, {user.displayName || user.email}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1F1A14] [text-wrap:balance]">
                {t.setupTitle}
              </h1>
              <p className="text-base text-[#63594D]">{t.setupSubtitle}</p>
            </div>

            {mode === 'choose' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setMode('create');
                  }}
                  className="text-left bg-white border border-[#E6DDD0] hover:border-[#C25E00] rounded-3xl p-6 space-y-4 transition-colors cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#FEF3E2] text-[#C25E00] flex items-center justify-center">
                    <PlusCircle className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-xl font-bold text-[#1F1A14]">{t.createHouse}</h2>
                    <p className="text-sm text-[#63594D] leading-relaxed">{t.createHouseDesc}</p>
                  </div>
                  <span className="inline-flex items-center text-sm font-semibold text-[#C25E00]">
                    {t.createNow} →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setMode('join');
                  }}
                  className="text-left bg-white border border-[#E6DDD0] hover:border-[#1B6B46] rounded-3xl p-6 space-y-4 transition-colors cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#E8F5EE] text-[#1B6B46] flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-xl font-bold text-[#1F1A14]">{t.joinHouse}</h2>
                    <p className="text-sm text-[#63594D] leading-relaxed">{t.joinHouseDesc}</p>
                  </div>
                  <span className="inline-flex items-center text-sm font-semibold text-[#1B6B46]">
                    {t.joinNow} →
                  </span>
                </button>
              </div>
            )}

            {mode === 'create' && (
              <form
                onSubmit={(e) => void handleCreateHouse(e)}
                className="bg-white border border-[#E6DDD0] rounded-3xl p-6 sm:p-8 space-y-5 max-w-lg mx-auto"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FEF3E2] text-[#C25E00] flex items-center justify-center">
                    <Home className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-[#1F1A14]">{t.createHouse}</h2>
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-[#1F1A14]">
                    {t.houseNameLabel}
                  </label>
                  <input
                    type="text"
                    value={houseName}
                    onChange={(e) => setHouseName(e.target.value)}
                    placeholder={t.houseNamePlaceholder}
                    maxLength={80}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base text-[#1F1A14]"
                  />
                </div>

                {formError && (
                  <p className="text-sm font-medium text-[#B91C1C] bg-[#FDECEC] rounded-xl px-4 py-3">
                    {formError}
                  </p>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setMode('choose')}
                    className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#C25E00] hover:bg-[#A44E00] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
                  >
                    {submitting ? '...' : t.createNow}
                  </button>
                </div>
              </form>
            )}

            {mode === 'join' && (
              <form
                onSubmit={(e) => void handleJoinHouse(e)}
                className="bg-white border border-[#E6DDD0] rounded-3xl p-6 sm:p-8 space-y-5 max-w-lg mx-auto"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#E8F5EE] text-[#1B6B46] flex items-center justify-center">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-[#1F1A14]">{t.joinHouse}</h2>
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-[#1F1A14]">
                    {t.familyCode}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t.enterCodePlaceholder}
                    className="w-full min-h-[54px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-2xl font-mono tracking-[0.28em] text-center text-[#1F1A14]"
                  />
                </div>

                {formError && (
                  <p className="text-sm font-medium text-[#B91C1C] bg-[#FDECEC] rounded-xl px-4 py-3">
                    {formError}
                  </p>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setMode('choose')}
                    className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || joinCode.length !== 6}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1B6B46] hover:bg-[#145537] disabled:opacity-50 text-white text-base font-semibold cursor-pointer"
                  >
                    {submitting ? '...' : t.joinNow}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
