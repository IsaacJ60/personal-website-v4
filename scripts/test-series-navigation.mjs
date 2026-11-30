import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'react') return {
    url: 'data:text/javascript,export function useEffect(effect){globalThis.navigationCleanup=effect()}',
    shortCircuit: true,
  };
  return next(specifier, context);
} });
// React's effect is replaced above so the guard can be exercised without a renderer.
const { useUnsavedChanges: mountGuard } = await import('../features/photo-portfolio/lib/use-unsaved-changes.ts');

function fixture(dirty, pending, leave = false) {
  const listeners = new Map();
  let prompts = 0;
  globalThis.window = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name, listener) { assert.equal(listeners.get(name), listener); listeners.delete(name); },
    confirm() { prompts++; return leave; },
  };
  const navigate = mountGuard(dirty, pending);
  let prevented = false;
  navigate({ preventDefault() { prevented = true; } });
  return { listeners, prompts, prevented };
}

test('unsaved-order guard keeps changes on Stay and permits an explicitly confirmed departure', () => {
  assert.equal(fixture(true, false, false).prevented, true);
  assert.equal(fixture(true, false, true).prevented, false);
});

test('in-flight saves block navigation without a discard prompt and clean lists navigate freely', () => {
  const saving = fixture(true, true);
  assert.equal(saving.prevented, true);
  assert.equal(saving.prompts, 0);
  const clean = fixture(false, false);
  assert.equal(clean.prevented, false);
  assert.equal(clean.prompts, 0);
  assert.equal(clean.listeners.size, 0);
});

test('unsaved-order guard protects reload/close and removes the warning when cleaned up', () => {
  const { listeners } = fixture(true, false);
  let warned = false;
  const event = { preventDefault() { warned = true; } };
  listeners.get('beforeunload')(event);
  assert.equal(warned, true);
  assert.equal(event.returnValue, '');
  globalThis.navigationCleanup();
  assert.equal(listeners.size, 0);
});
