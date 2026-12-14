import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error occurred',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Apna Ghar ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const isQuota = this.state.errorMessage.toLowerCase().includes('quota');
      return (
        <div className="min-h-screen bg-[#FBF8F3] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E6DDD0] rounded-2xl p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#FDECEC] text-[#B91C1C] mx-auto flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-[#1F1A14]">
              कुछ तकनीकी समस्या आई / Something went wrong
            </h1>
            <p className="text-sm text-[#63594D] leading-relaxed">
              {isQuota
                ? 'आज का फ़ायरबेस डेटाबेस कोटा पूरा हो गया है। कृपया कल फिर प्रयास करें। (Daily database quota reached.)'
                : 'कृपया पेज को दोबारा लोड करें। आपका सेव किया हुआ डेटा सुरक्षित है। (Please reload the page; your saved household data is safe.)'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C25E00] text-white font-semibold px-5 py-3 hover:bg-[#A44E00] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              दोबारा लोड करें / Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
