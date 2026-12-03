import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * 予期しないレンダリングエラーおよびFirestore例外を捕捉するエラーバウンダリ。
 */
interface BoundaryProps {
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

export class KuroBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('アプリ境界エラー捕捉:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050507] text-[#E2E8F0] flex items-center justify-center p-4">
          <div className="glass-card max-w-md w-full p-8 text-center">
            <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-[#FF4A4A]/15 border border-[#FF4A4A]/30 flex items-center justify-center text-[#FF4A4A]">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white mb-2">Unexpected Error</h1>
            <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">
              The portal encountered an unexpected state. Reload to return safely.
            </p>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/';
              }}
              className="cta-red-orange inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[14px] text-sm font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
