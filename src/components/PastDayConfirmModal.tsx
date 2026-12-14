import { useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { useHousehold } from '../context/HouseholdContext';
import { getT } from '../i18n/translations';
import { formatDisplayDate } from '../utils/format';

export interface PastDayConfirmRequest {
  dateStr: string;
  originalSummary: string;
  newSummary: string;
  onConfirm: () => Promise<void> | void;
}

interface PastDayConfirmModalProps {
  request: PastDayConfirmRequest | null;
  onClose: () => void;
}

export function PastDayConfirmModal({ request, onClose }: PastDayConfirmModalProps) {
  const { lang } = useHousehold();
  const t = getT(lang);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setChecked(false);
    setBusy(false);
  }, [request]);

  if (!request) return null;

  const handleConfirm = async () => {
    if (!checked || busy) return;
    setBusy(true);
    try {
      await request.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FEF7E0] text-[#B45309] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1F1A14]">{t.pastDayWarningTitle}</h2>
              <p className="text-xs text-[#63594D] mt-0.5">{t.pastDayWarningDesc}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#FBF8F3] border border-[#E6DDD0] p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#63594D]">{t.recordDate}</span>
            <span className="font-bold text-[#1F1A14] tabular-nums">
              {formatDisplayDate(request.dateStr, lang)}
            </span>
          </div>
          <div className="h-px bg-[#E6DDD0]" />
          <div className="flex items-start justify-between gap-3">
            <span className="text-[#63594D] shrink-0">{t.originalValue}</span>
            <span className="font-semibold text-[#B91C1C] text-right">{request.originalSummary}</span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="text-[#63594D] shrink-0">{t.newValue}</span>
            <span className="font-semibold text-[#1B6B46] text-right">{request.newSummary}</span>
          </div>
        </div>

        <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E6DDD0] bg-white cursor-pointer select-none min-h-[48px]">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-1 w-5 h-5 accent-[#C25E00] rounded shrink-0 cursor-pointer"
          />
          <span className="text-sm font-medium text-[#1F1A14] leading-snug">
            {t.confirmCheckboxLabel}
          </span>
        </label>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={!checked || busy}
            onClick={() => void handleConfirm()}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#B45309] hover:bg-[#92400E] disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
          >
            {busy ? '...' : t.yesConfirmChange}
          </button>
        </div>
      </div>
    </div>
  );
}
