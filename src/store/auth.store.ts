import { create } from 'zustand';
import type { DynamicPermissionMap } from '@/lib/rbac';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  isSuperAdmin: boolean;
  employeeId?: string;
  permissions: DynamicPermissionMap;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  setUser: (user: AuthUser | null) => void;
  setLoading: (loading: boolean) => void;
  fetchMe: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  can: (moduleCode: string, action: string) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  setUser: (user) => set({ user, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),
  fetchMe: async () => {
    set({ isLoading: true });
    try {
      const res = await fetch('/api/auth/me?lite=1', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        set({ user: null, isLoading: false });
        return null;
      }
      const json = await res.json();
      const user = json.data?.user ?? null;
      set({ user, isLoading: false });
      return user;
    } catch {
      set({ user: null, isLoading: false });
      return null;
    }
  },
  logout: async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      set({ user: null, isLoading: false });
    }
  },
  can: (moduleCode, action) => {
    const user = get().user;
    if (!user) return false;
    if (user.isSuperAdmin) return true;
    const mod = user.permissions?.[moduleCode.toUpperCase()];
    if (!mod) return false;
    return Boolean(mod[action.toUpperCase()] || mod['MANAGE']);
  },
}));
