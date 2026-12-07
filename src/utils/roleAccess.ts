import { UserRole } from '../types';
import type { NavView } from '../components/Sidebar';

const CHEF_ALLOWED_VIEWS: readonly NavView[] = [
  'chef_kitchen',
  'bom_report',
  'menu',
  'inventory',
];

const MANAGER_ALLOWED_VIEWS: readonly NavView[] = [
  'dashboard',
  'chef_kitchen',
  'bom_report',
  'menu',
  'inventory',
  'forecast',
  'finance',
  'audit',
];

export function canRoleAccessView(role: UserRole | null | undefined, view: NavView): boolean {
  if (!role) return false;
  if (role === 'head_chef') {
    return CHEF_ALLOWED_VIEWS.includes(view);
  }
  if (role === 'manager' || role === 'admin') {
    return MANAGER_ALLOWED_VIEWS.includes(view);
  }
  return false;
}

export function getDefaultViewForRole(role: UserRole | null | undefined): NavView {
  return role === 'head_chef' ? 'chef_kitchen' : 'dashboard';
}

export function resolveSafeViewForRole(role: UserRole | null | undefined, requestedView: NavView): NavView {
  if (canRoleAccessView(role, requestedView)) {
    return requestedView;
  }
  return getDefaultViewForRole(role);
}
