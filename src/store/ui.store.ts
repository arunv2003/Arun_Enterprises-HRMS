import { create } from 'zustand';

export type ToastSeverity = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  severity: ToastSeverity;
}

interface UIState {
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  themeMode: 'light' | 'dark';
  toasts: ToastItem[];
  unreadNotificationCount: number;
  toggleSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleThemeMode: () => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
  addToast: (message: string, severity?: ToastSeverity) => void;
  removeToast: (id: string) => void;
  setUnreadNotificationCount: (count: number) => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  themeMode: 'light',
  toasts: [],
  unreadNotificationCount: 0,
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  toggleThemeMode: () =>
    set((state) => {
      const next = state.themeMode === 'light' ? 'dark' : 'light';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
        localStorage.setItem('hrms_theme', next);
      }
      return { themeMode: next };
    }),
  setThemeMode: (mode) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', mode === 'dark');
      localStorage.setItem('hrms_theme', mode);
    }
    set({ themeMode: mode });
  },
  addToast: (message, severity = 'info') =>
    set((state) => ({
      toasts: [
        ...state.toasts,
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, message, severity },
      ],
    })),
  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  setUnreadNotificationCount: (count) =>
    set({ unreadNotificationCount: Math.max(0, count) }),
}));
