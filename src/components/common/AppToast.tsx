import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type AppToastType = 'success' | 'error' | 'info';

export interface AppToastMessage {
  id: number;
  message: string;
  type: AppToastType;
}

type ToastListener = (toast: AppToastMessage) => void;

const listeners = new Set<ToastListener>();
let nextToastId = 1;

export function showAppToast(message: string, type: AppToastType = 'info'): void {
  const toast: AppToastMessage = {
    id: nextToastId++,
    message,
    type,
  };
  listeners.forEach((listener) => listener(toast));
}

export const AppToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<AppToastMessage[]>([]);

  useEffect(() => {
    const handleToast: ToastListener = (toast) => {
      setToasts((prev) => [...prev.slice(-2), toast]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== toast.id));
      }, 3600);
    };

    listeners.add(handleToast);
    return () => {
      listeners.delete(handleToast);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 right-4 sm:right-6 z-[10000] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';

        const containerClasses = isSuccess
          ? 'border-emerald-500/40 shadow-emerald-950/50'
          : isError
            ? 'border-[#ff8679]/60 shadow-rose-950/50'
            : 'border-[#ff8679]/40 shadow-black/60';

        const barClasses = isSuccess
          ? 'bg-emerald-500'
          : isError
            ? 'bg-rose-500'
            : 'bg-[#ff8679]';

        const iconWrapClasses = isSuccess
          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
          : isError
            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
            : 'bg-[#ff8679]/15 text-[#ff8679] border-[#ff8679]/30';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`relative overflow-hidden pointer-events-auto rounded-2xl border bg-[#12121c]/95 backdrop-blur-xl p-3.5 shadow-2xl text-zinc-100 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200 ${containerClasses}`}
          >
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${barClasses}`} />

            <div className={`mt-0.5 w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${iconWrapClasses}`}>
              {isSuccess ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : isError ? (
                <AlertCircle className="w-4 h-4" />
              ) : (
                <Info className="w-4 h-4" />
              )}
            </div>

            <p className="flex-1 text-xs sm:text-sm font-medium leading-snug text-zinc-100 pt-1 pr-1">
              {toast.message}
            </p>

            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
              aria-label="Fermer la notification"
              className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
