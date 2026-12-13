'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import Avatar from '@mui/material/Avatar';
import MenuMui from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Divider from '@mui/material/Divider';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

export function Topbar() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const can = useAuthStore((s) => s.can);
  const logout = useAuthStore((s) => s.logout);
  const themeMode = useUIStore((s) => s.themeMode);
  const toggleThemeMode = useUIStore((s) => s.toggleThemeMode);
  const setMobileSidebarOpen = useUIStore((s) => s.setMobileSidebarOpen);
  const addToast = useUIStore((s) => s.addToast);
  const unreadNotificationCount = useUIStore((s) => s.unreadNotificationCount);
  const setUnreadNotificationCount = useUIStore(
    (s) => s.setUnreadNotificationCount
  );

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [globalQuery, setGlobalQuery] = useState('');

  const canViewNotifications = Boolean(user && can('NOTIFICATION', 'VIEW'));

  const refreshUnreadCount = useCallback(async () => {
    if (!canViewNotifications) return;
    try {
      const res = await fetch('/api/notifications', { credentials: 'include' });
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.data)) {
        const unread = json.data.filter(
          (item: { isRead?: boolean }) => !item.isRead
        ).length;
        setUnreadNotificationCount(unread);
      }
    } catch {
      // Ignore transient network errors for background badge polling
    }
  }, [canViewNotifications, setUnreadNotificationCount]);

  useEffect(() => {
    if (!canViewNotifications) {
      setUnreadNotificationCount(0);
      return;
    }
    refreshUnreadCount();
    const timer = setInterval(refreshUnreadCount, 30000);
    const handleFocus = () => refreshUnreadCount();
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
    };
  }, [canViewNotifications, refreshUnreadCount, setUnreadNotificationCount]);

  const handleLogout = async () => {
    setAnchorEl(null);
    await logout();
    addToast('Signed out successfully', 'info');
    router.push('/login');
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalQuery.trim()) return;
    router.push(`/employees?search=${encodeURIComponent(globalQuery.trim())}`);
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase()
    : 'U';

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur-md sm:h-16 sm:px-4 lg:px-6 dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          aria-label="Open menu"
          className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>

        <form onSubmit={handleGlobalSearch} className="relative w-full max-w-xs sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Search employees..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
          />
        </form>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleThemeMode}
          aria-label="Toggle light or dark mode"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {themeMode === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => router.push('/notifications')}
          aria-label="Notifications"
          className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Bell className="h-4 w-4" />
          {unreadNotificationCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-bold text-white shadow-sm">
              {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={(e) => setAnchorEl(e.currentTarget)}
          className="flex items-center gap-2.5 rounded-lg py-1 pr-2 pl-1 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Avatar
            src={user?.avatarUrl}
            sx={{ width: 32, height: 32, fontSize: '0.8rem', bgcolor: '#2563eb' }}
          >
            {initials}
          </Avatar>
          <div className="hidden text-left md:block">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {user ? `${user.firstName} ${user.lastName}` : 'Loading...'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {user?.roleName || ''}
            </p>
          </div>
        </button>

        <MenuMui
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={() => setAnchorEl(null)}
          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        >
          <MenuItem
            onClick={() => {
              setAnchorEl(null);
              router.push('/profile');
            }}
          >
            <UserIcon className="mr-2 h-4 w-4" />
            Profile
          </MenuItem>
          <MenuItem
            onClick={() => {
              setAnchorEl(null);
              router.push('/dashboard');
            }}
          >
            <LayoutDashboard className="mr-2 h-4 w-4" />
            Dashboard
          </MenuItem>
          <Divider />
          <MenuItem onClick={handleLogout} sx={{ color: 'error.main' }}>
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </MenuItem>
        </MenuMui>
      </div>
    </header>
  );
}
