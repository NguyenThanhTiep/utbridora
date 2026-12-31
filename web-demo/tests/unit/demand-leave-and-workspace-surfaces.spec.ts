import { test, expect } from '@playwright/test';
import { canLeaveDemand } from '../../src/modules/cooperation/navigation';
import {
  workspaceFrames,
  portalSpotlightTargets,
  internshipSpotlightTargets,
  studentSpotlightTargets,
} from '../../src/ui/workspaceSurfaces';

function withMockWindow(fn: (target: EventTarget) => Promise<void> | void) {
  const prev = (globalThis as { window?: unknown }).window;
  const target = new EventTarget();
  (globalThis as { window?: unknown }).window = target;
  const cleanup = () => {
    if (prev === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prev;
  };
  return Promise.resolve().then(() => fn(target)).finally(cleanup);
}

test.describe('cooperation/navigation canLeaveDemand and ui/workspaceSurfaces', () => {
  test('canLeaveDemand dispatches cancelable demand-before-leave event and allows leaving when not canceled', async () => {
    await withMockWindow(async (win) => {
      let seenEvent: Event | null = null;
      win.addEventListener('demand-before-leave', (event) => { seenEvent = event; });

      expect(canLeaveDemand()).toBe(true);
      expect(seenEvent).not.toBeNull();
      expect(seenEvent!.type).toBe('demand-before-leave');
      expect(seenEvent!.cancelable).toBe(true);
      await Promise.resolve();
    });
  });

  test('canLeaveDemand memoizes a denial across synchronous nested calls and fires the event only once', async () => {
    await withMockWindow(async (win) => {
      let dispatchCount = 0;
      win.addEventListener('demand-before-leave', (event) => {
        dispatchCount += 1;
        event.preventDefault();
      });

      const first = canLeaveDemand();
      const second = canLeaveDemand();
      const third = canLeaveDemand();

      expect(first).toBe(false);
      expect(second).toBe(false);
      expect(third).toBe(false);
      expect(dispatchCount).toBe(1);
      await Promise.resolve();
    });
  });

  test('canLeaveDemand resets memoized decision after microtask so a subsequent user action re-evaluates', async () => {
    await withMockWindow(async (win) => {
      let block = true;
      let calls = 0;
      win.addEventListener('demand-before-leave', (event) => {
        calls += 1;
        if (block) event.preventDefault();
      });

      expect(canLeaveDemand()).toBe(false);
      expect(canLeaveDemand()).toBe(false);
      expect(calls).toBe(1);

      await Promise.resolve();
      block = false;
      expect(canLeaveDemand()).toBe(true);
      expect(calls).toBe(2);
      await Promise.resolve();
    });
  });

  test('workspaceFrames lists canonical panel, drawer, and card container selectors', () => {
    const parts = workspaceFrames.split(',').map(s => s.trim());
    expect(parts).toEqual([
      '.panel',
      '.portal-context-bar',
      '.portal-welcome',
      '.portal-subpage-sheet',
      '.school-section-card',
      '.portal-workspace.is-school .portal-page-header:not(.is-overview)',
      '.workflow-detail-drawer',
      '.internship-group-card',
      '.stat-card',
      '.account-membership',
      '.t3-task-card',
      '.taxonomy-version',
    ]);
  });

  test('portalSpotlightTargets includes workspaceFrames and excludes disabled interactive buttons', () => {
    expect(portalSpotlightTargets).toContain(workspaceFrames);
    expect(portalSpotlightTargets).toContain('button.portal-stat:not(:disabled)');
    expect(portalSpotlightTargets).toContain('button.portal-shortcut:not(:disabled)');
    expect(portalSpotlightTargets).toContain('button.kpi-card:not(:disabled)');
    expect(portalSpotlightTargets).toContain('.matching-counts > button:not(:disabled)');
    expect(portalSpotlightTargets).toContain('.proposal-card');
    expect(portalSpotlightTargets).toContain('.placement-item-card');
  });

  test('internshipSpotlightTargets scopes to app-page-stage with :not(:disabled) and studentSpotlightTargets extends workspaceFrames', () => {
    expect(internshipSpotlightTargets.startsWith('.app-page-stage :is(')).toBe(true);
    expect(internshipSpotlightTargets.endsWith('):not(:disabled)')).toBe(true);
    for (const selector of ['.t3-kpis > div', '.hr-kpi-card', '.t3-grade-row', '.t3-task-card', '.t3-group-banner']) {
      expect(internshipSpotlightTargets).toContain(selector);
    }

    expect(studentSpotlightTargets).toContain(workspaceFrames);
    for (const selector of ['.student-home-stat', '.student-home-row', '.student-opp-card']) {
      expect(studentSpotlightTargets).toContain(selector);
    }
  });
});
