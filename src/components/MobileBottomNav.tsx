import React from 'react';
import { LayoutDashboard, Landmark, PiggyBank, Bot } from 'lucide-react';
import { CoreTabId } from '../types';
import { triggerHaptic } from '../services/telegram';

interface MobileBottomNavProps {
  activeTab: CoreTabId;
  onSelectTab: (tab: CoreTabId) => void;
}

const TABS: Array<{ id: CoreTabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Капитал', icon: <LayoutDashboard className="w-5 h-5" /> },
  { id: 'ovdp', label: 'ОВДП', icon: <Landmark className="w-5 h-5" /> },
  { id: 'jars', label: 'Моно', icon: <PiggyBank className="w-5 h-5" /> },
  { id: 'advisor', label: 'Стратегия', icon: <Bot className="w-5 h-5" /> },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D1320]/95 backdrop-blur-md border-t border-slate-800/90 pb-[env(safe-area-inset-bottom)]"
      aria-label="Мобильная навигация"
    >
      <div className="grid grid-cols-4 h-14 items-center px-1">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onSelectTab(tab.id);
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isActive ? 'text-emerald-400' : 'text-slate-400 active:text-slate-200'
              }`}
            >
              {tab.icon}
              <span className="text-[11px] font-medium tracking-tight leading-none">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
