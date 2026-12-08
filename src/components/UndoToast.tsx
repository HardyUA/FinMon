import React, { useEffect, useState } from 'react';
import { RotateCcw, X, ShieldAlert, History } from 'lucide-react';

export interface UndoActionInfo {
  id: string;
  message: string;
  subMessage?: string;
  onUndo: () => void;
  onOpenHistory?: () => void;
  timestamp?: number;
  durationMs?: number;
}

interface UndoToastProps {
  actionInfo: UndoActionInfo | null;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({ actionInfo, onDismiss }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (actionInfo) {
      setVisible(true);
      const timer = setTimeout(() => {
        setVisible(false);
        onDismiss();
      }, actionInfo.durationMs || 10000);
      return () => clearTimeout(timer);
    } else {
      setVisible(false);
    }
  }, [actionInfo]);

  if (!actionInfo || !visible) return null;

  return (
    <aside
      aria-label="Уведомление об отмене действия"
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-3 right-3 sm:left-auto sm:right-6 z-50 max-w-md sm:w-auto animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      <div className="bg-[#131B2A] border border-amber-500/40 text-slate-100 rounded-xl p-3.5 shadow-2xl shadow-black/80 flex items-center gap-3 backdrop-blur-md">
        <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-4 h-4" />
        </div>

        <div className="flex-1 min-w-0 pr-1">
          <p className="text-xs font-semibold text-white truncate">{actionInfo.message}</p>
          <p className="text-[11px] text-slate-400 truncate">
            {actionInfo.subMessage || 'Создана точка восстановления. Можно вернуть как было.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => {
              actionInfo.onUndo();
              setVisible(false);
              onDismiss();
            }}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors shadow-sm cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Отменить</span>
          </button>

          {actionInfo.onOpenHistory && (
            <button
              onClick={() => {
                actionInfo.onOpenHistory?.();
                setVisible(false);
                onDismiss();
              }}
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Открыть точки восстановления"
            >
              <History className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => {
              setVisible(false);
              onDismiss();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Закрыть"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
