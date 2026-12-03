import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

/**
 * アプリケーションエントリーポイント。
 * 外部ブラウザ拡張機能 (chrome-extension:// 等) 起因の未捕捉エラーおよび拒否イベントによる誤検知を抑制する。
 */
function isExternalExtensionFault(filename?: string, message?: string, stack?: string): boolean {
  const combinedSource = `${filename || ''} ${stack || ''}`;
  if (/(chrome|moz|safari)-extension:\/\//i.test(combinedSource)) {
    return true;
  }
  if ((message || '').includes('Cannot set property fetch of #<Window>')) {
    return true;
  }
  return false;
}

window.addEventListener(
  'error',
  (event: ErrorEvent) => {
    const errStack = event.error instanceof Error ? event.error.stack : undefined;
    if (isExternalExtensionFault(event.filename, event.message, errStack)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

window.addEventListener(
  'unhandledrejection',
  (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason || '');
    const stack = reason instanceof Error ? reason.stack : undefined;
    if (isExternalExtensionFault(undefined, msg, stack)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
