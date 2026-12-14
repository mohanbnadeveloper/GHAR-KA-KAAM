import { useState } from 'react';
import { Check, Copy, Home, LogOut, Users, X } from 'lucide-react';
import { useHousehold } from '../context/HouseholdContext';
import { getT } from '../i18n/translations';

interface FamilySettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function FamilySettingsModal({ open, onClose }: FamilySettingsModalProps) {
  const {
    lang,
    household,
    members,
    user,
    updateHouseName,
    leaveHouse,
    signOutUser,
    showToast,
  } = useHousehold();
  const t = getT(lang);

  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(household?.houseName || '');
  const [confirmLeave, setConfirmLeave] = useState(false);

  if (!open || !household) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(household.familyCode);
      setCopied(true);
      showToast(t.copied);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(`${t.familyCode}: ${household.familyCode}`);
    }
  };

  const handleSaveName = async () => {
    if (!nameDraft.trim()) return;
    await updateHouseName(nameDraft);
    setEditingName(false);
    showToast(lang === 'hi' ? 'घर का नाम अपडेट हो गया' : 'House name updated');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#1F1A14]">{t.settings}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 6-Digit Family Code Box */}
        <div className="rounded-2xl bg-[#FEF3E2] border border-[#F3D5A5] p-5 space-y-3">
          <p className="text-sm font-semibold text-[#9A4A00]">{t.familyCode}</p>
          <div className="flex items-center justify-between gap-3">
            <span className="text-3xl font-mono font-bold tracking-[0.22em] text-[#1F1A14] tabular-nums">
              {household.familyCode}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] px-4 rounded-xl bg-[#C25E00] hover:bg-[#A44E00] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? t.copied : t.copyCode}
            </button>
          </div>
          <p className="text-xs text-[#63594D]">
            {lang === 'hi'
              ? 'यह 6 अंकों का कोड परिवार के दूसरे सदस्य को दें ताकि सब एक ही घर का हिसाब लाइव देख सकें।'
              : 'Share this 6-digit code with family members so everyone updates the same home live.'}
          </p>
        </div>

        {/* House Name */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#63594D] inline-flex items-center gap-1.5">
              <Home className="w-4 h-4" />
              {t.houseNameLabel}
            </span>
            {!editingName && (
              <button
                type="button"
                onClick={() => {
                  setNameDraft(household.houseName);
                  setEditingName(true);
                }}
                className="text-sm font-semibold text-[#C25E00] cursor-pointer"
              >
                {t.edit}
              </button>
            )}
          </div>
          {editingName ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={80}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base"
              />
              <button
                type="button"
                onClick={() => void handleSaveName()}
                className="min-h-[44px] px-4 rounded-xl bg-[#1B6B46] text-white text-sm font-semibold cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          ) : (
            <p className="text-lg font-bold text-[#1F1A14]">{household.houseName}</p>
          )}
        </div>

        {/* Family Members */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#63594D] inline-flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            {t.familyMembers} ({members.length})
          </h3>
          <div className="divide-y divide-[#F0E9DE] border border-[#E6DDD0] rounded-2xl overflow-hidden">
            {members.map((m) => (
              <div key={m.uid} className="px-4 py-3 flex items-center justify-between bg-white">
                <span className="text-base font-medium text-[#1F1A14]">
                  {m.displayName} {m.uid === user?.uid ? (lang === 'hi' ? '(आप)' : '(You)') : ''}
                </span>
                <span className="text-xs font-medium text-[#63594D]">
                  {m.role === 'creator'
                    ? lang === 'hi'
                      ? 'प्रमुख'
                      : 'Creator'
                    : lang === 'hi'
                      ? 'सदस्य'
                      : 'Member'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="pt-2 border-t border-[#E6DDD0] space-y-3">
          {!confirmLeave ? (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="w-full min-h-[46px] rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#B91C1C] hover:bg-[#FDECEC] cursor-pointer"
            >
              {t.leaveHouse}
            </button>
          ) : (
            <div className="rounded-xl bg-[#FDECEC] p-4 space-y-3">
              <p className="text-sm font-semibold text-[#B91C1C]">{t.leaveHouseConfirm}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#E6DDD0] text-sm font-semibold text-[#1F1A14] cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await leaveHouse();
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer"
                >
                  {t.leaveHouse}
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={async () => {
              onClose();
              await signOutUser();
            }}
            className="w-full min-h-[46px] rounded-xl bg-[#F4EFE6] text-sm font-semibold text-[#1F1A14] hover:bg-[#EBE3D6] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.signOut}
          </button>
        </div>
      </div>
    </div>
  );
}
