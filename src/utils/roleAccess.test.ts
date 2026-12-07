import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canRoleAccessView,
  getDefaultViewForRole,
  resolveSafeViewForRole,
} from './roleAccess';

test('head_chef is restricted strictly to chef kitchen and kitchen operational views', () => {
  assert.equal(getDefaultViewForRole('head_chef'), 'chef_kitchen');
  assert.equal(canRoleAccessView('head_chef', 'chef_kitchen'), true);
  assert.equal(canRoleAccessView('head_chef', 'bom_report'), true);
  assert.equal(canRoleAccessView('head_chef', 'menu'), true);
  assert.equal(canRoleAccessView('head_chef', 'inventory'), true);

  // Blocked manager views
  assert.equal(canRoleAccessView('head_chef', 'dashboard'), false);
  assert.equal(canRoleAccessView('head_chef', 'finance'), false);
  assert.equal(canRoleAccessView('head_chef', 'forecast'), false);
  assert.equal(canRoleAccessView('head_chef', 'audit'), false);

  // Attempting to route head_chef to manager views falls back safely to chef_kitchen
  assert.equal(resolveSafeViewForRole('head_chef', 'dashboard'), 'chef_kitchen');
  assert.equal(resolveSafeViewForRole('head_chef', 'finance'), 'chef_kitchen');
  assert.equal(resolveSafeViewForRole('head_chef', 'audit'), 'chef_kitchen');
});

test('manager and admin can access both manager and head_chef dashboards', () => {
  assert.equal(getDefaultViewForRole('manager'), 'dashboard');
  assert.equal(getDefaultViewForRole('admin'), 'dashboard');

  for (const role of ['manager', 'admin'] as const) {
    assert.equal(canRoleAccessView(role, 'dashboard'), true);
    assert.equal(canRoleAccessView(role, 'chef_kitchen'), true);
    assert.equal(canRoleAccessView(role, 'bom_report'), true);
    assert.equal(canRoleAccessView(role, 'finance'), true);
    assert.equal(canRoleAccessView(role, 'forecast'), true);
    assert.equal(canRoleAccessView(role, 'audit'), true);
    assert.equal(canRoleAccessView(role, 'menu'), true);
    assert.equal(canRoleAccessView(role, 'inventory'), true);
    assert.equal(resolveSafeViewForRole(role, 'chef_kitchen'), 'chef_kitchen');
  }
});

test('unauthenticated role (null/undefined) cannot access any protected view', () => {
  assert.equal(canRoleAccessView(null, 'dashboard'), false);
  assert.equal(canRoleAccessView(null, 'chef_kitchen'), false);
  assert.equal(canRoleAccessView(undefined, 'finance'), false);
});
