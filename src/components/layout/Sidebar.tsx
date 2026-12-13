'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  History,
  Laptop,
  Layers,
  LayoutDashboard,
  MapPin,
  Receipt,
  Settings,
  ShieldCheck,
  Timer,
  TrendingUp,
  UserCog,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { NAVIGATION_GROUPS } from '@/config/navigation';
import { ArunLogo } from '@/components/ui/ArunLogo';
import { SidebarSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Bell,
  Users,
  Building2,
  Briefcase,
  MapPin,
  Clock,
  CalendarDays,
  Timer,
  CalendarCheck,
  Wallet,
  Layers,
  FileText,
  Receipt,
  UserPlus,
  TrendingUp,
  GraduationCap,
  Laptop,
  BarChart3,
  UserCog,
  ShieldCheck,
  Settings,
  History,
};

export function Sidebar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const can = useAuthStore((s) => s.can);
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const mobileOpen = useUIStore((s) => s.mobileSidebarOpen);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const setMobileSidebarOpen = useUIStore((s) => s.setMobileSidebarOpen);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    organization: true,
    'time-attendance': true,
    compensation: true,
    talent: true,
    governance: true,
  });

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const navContent = (
    <div className="flex h-full flex-col border-r border-slate-800 bg-gradient-to-b from-slate-900 via-slate-900 to-indigo-950 text-slate-100">
      <div
        className={`flex h-16 items-center border-b border-slate-800/80 ${
          collapsed ? 'justify-center px-2' : 'w-full'
        }`}
      >
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`hidden cursor-pointer items-center overflow-hidden lg:flex ${
            collapsed ? 'shrink-0' : 'h-full w-full'
          }`}
        >
          <ArunLogo
            showText={!collapsed}
            size={collapsed ? 'sm' : 'md'}
            subtitle="Enterprise HRMS"
            inverted
            className={collapsed ? '' : 'h-full w-full'}
          />
        </button>

        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close sidebar"
          className="flex h-full w-full cursor-pointer items-center overflow-hidden lg:hidden"
        >
          <ArunLogo
            showText
            size="md"
            subtitle="Enterprise HRMS"
            inverted
            className="h-full w-full"
          />
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {isLoading && !user ? (
          <SidebarSkeleton collapsed={collapsed} />
        ) : (
          NAVIGATION_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) =>
            can(item.moduleCode, 'VIEW')
          );
          if (visibleItems.length === 0) return null;

          const isGroupOpen = openGroups[group.id] ?? true;

          return (
            <div key={group.id}>
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="mb-1.5 flex w-full items-center justify-between px-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-200"
                >
                  <span>{group.label}</span>
                  {isGroupOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
              )}

              {(collapsed || isGroupOpen) && (
                <ul className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = ICON_MAP[item.iconName] || LayoutDashboard;
                    const active =
                      pathname === item.href ||
                      (item.href !== '/dashboard' &&
                        pathname.startsWith(`${item.href}/`));

                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileSidebarOpen(false)}
                          title={collapsed ? item.label : undefined}
                          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                            active
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          } ${collapsed ? 'justify-center px-2' : ''}`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
          })
        )}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw]">{navContent}</div>
        </div>
      )}
    </>
  );
}
