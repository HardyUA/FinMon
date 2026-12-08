import React from 'react';
import {
  LayoutDashboard,
  Landmark,
  PiggyBank,
  Bot,
  DatabaseBackup,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { CoreTabId } from '../types';

export interface NavItemDef {
  id: CoreTabId;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ReactNode;
}

export const CORE_NAV_ITEMS: NavItemDef[] = [
  {
    id: 'overview',
    label: 'Капитал',
    shortLabel: 'Капитал',
    description: 'Сводка и динамика',
    icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'ovdp',
    label: 'ОВДП',
    shortLabel: 'ОВДП',
    description: 'Облигации и купоны',
    icon: <Landmark className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'jars',
    label: 'Моно',
    shortLabel: 'Моно',
    description: 'Карты, банки, 0%',
    icon: <PiggyBank className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'advisor',
    label: 'Стратегия',
    shortLabel: 'Стратегия',
    description: 'ИИ, каскад и DRIP',
    icon: <Bot className="w-4 h-4 shrink-0" />,
  },
];

export function getNavItemById(id: CoreTabId): NavItemDef {
  return CORE_NAV_ITEMS.find((i) => i.id === id) || CORE_NAV_ITEMS[0];
}

interface DesktopSidebarProps {
  activeTab: CoreTabId;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: CoreTabId) => void;
  onOpenBackupModal: (tab?: 'export' | 'import' | 'history') => void;
  onOpenSettings: () => void;
  snapshotsCount: number;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeTab,
  collapsed,
  onToggleCollapse,
  onSelectTab,
  onOpenBackupModal,
  onOpenSettings,
  snapshotsCount,
}) => {
  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-[#0D1320] border-r border-slate-800/80 transition-[width] duration-200 select-none ${
        collapsed ? 'w-[64px]' : 'w-[216px]'
      }`}
    >
      {/* Brand Row */}
      <div
        className={`h-14 flex items-center border-b border-slate-800/80 shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4 text-emerald-400" />
          </div>
          {!collapsed && (
            <span className="text-sm font-bold tracking-tight text-white">FinMon</span>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Свернуть панель"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 4 Core Screens */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {CORE_NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'
              } ${
                isActive
                  ? 'bg-emerald-500/12 text-emerald-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 font-medium'
              }`}
            >
              <span className={isActive ? 'text-emerald-400' : 'text-slate-500'}>{item.icon}</span>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-sm leading-tight truncate">{item.label}</div>
                  <div className="text-xs text-slate-500 truncate">{item.description}</div>
                </div>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Utility Footer */}
      <div className="p-2.5 border-t border-slate-800/80 space-y-1 shrink-0">
        <button
          type="button"
          onClick={onOpenSettings}
          title={collapsed ? 'Настройки' : undefined}
          className={`w-full flex items-center gap-2.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
          }`}
        >
          <Settings className="w-4 h-4 text-slate-400 shrink-0" />
          {!collapsed && <span className="text-xs font-medium truncate">Настройки и ИИ</span>}
        </button>

        <button
          type="button"
          onClick={() => onOpenBackupModal('export')}
          title={collapsed ? 'Бэкап и экспорт данных' : undefined}
          className={`w-full flex items-center gap-2.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
          }`}
        >
          <DatabaseBackup className="w-4 h-4 text-sky-400 shrink-0" />
          {!collapsed && (
            <>
              <span className="text-xs font-medium truncate flex-1 text-left">Бэкап данных</span>
              {snapshotsCount > 0 && (
                <span className="text-xs font-mono text-slate-500">{snapshotsCount}</span>
              )}
            </>
          )}
        </button>

        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Развернуть панель"
            className="w-full flex items-center justify-center px-2 py-2 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  );
};
