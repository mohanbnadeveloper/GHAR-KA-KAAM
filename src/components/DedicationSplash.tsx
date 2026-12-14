import { useEffect } from 'react';
import { Home } from 'lucide-react';

interface DedicationSplashProps {
  onFinish: () => void;
}

export function DedicationSplash({ onFinish }: DedicationSplashProps) {
  useEffect(() => {
    const timer = setTimeout(onFinish, 2750);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center select-none"
      style={{
        background: 'linear-gradient(160deg, #FFFDF8 0%, #FEF3DF 52%, #FCE4BF 100%)',
      }}
    >
      <div className="max-w-lg w-full flex flex-col items-center">
        <div className="w-16 h-16 rounded-2xl bg-[#C25E00] text-white flex items-center justify-center shadow-sm mb-6">
          <Home className="w-8 h-8" />
        </div>

        <p className="text-sm font-semibold tracking-wide text-[#9A4A00] mb-6">
          अपना घर · Apna Ghar
        </p>

        <h1 className="text-2xl sm:text-3xl font-bold text-[#1F1A14] leading-snug mb-5 [text-wrap:balance]">
          माँ और पापा को समर्पित 🙏
        </h1>

        <blockquote className="text-lg sm:text-xl font-medium text-[#3F3326] leading-relaxed space-y-1.5 mb-10 [text-wrap:balance]">
          <p>&ldquo;आपने मुझे यह जीवन और मेरी हर खुशी दी है।</p>
          <p>अब मेरी बारी है कि मैं आपको कुछ दे सकूँ।&rdquo;</p>
        </blockquote>

        <div className="w-56 sm:w-64 h-1.5 rounded-full bg-[#E8D5B7] overflow-hidden">
          <div className="h-full w-full rounded-full bg-[#C25E00] animate-splash-progress" />
        </div>
      </div>
    </div>
  );
}
