import { afterEach, describe, expect, it, vi } from 'vitest';
import { mouseCaptured, releaseMouse } from '../../core/input/mouseCapture';

afterEach(() => vi.unstubAllGlobals());

describe('holding the mouse', () => {
  it('does nothing on an iPhone, which knows no such thing', () => {
    vi.stubGlobal('document', {});
    expect(mouseCaptured()).toBe(false);
    expect(() => releaseMouse()).not.toThrow();
  });

  it('gives the mouse back only when it is held', () => {
    const exitPointerLock = vi.fn();
    vi.stubGlobal('document', { pointerLockElement: null, exitPointerLock });
    releaseMouse();
    expect(exitPointerLock).not.toHaveBeenCalled();
    vi.stubGlobal('document', { pointerLockElement: {}, exitPointerLock });
    releaseMouse();
    expect(exitPointerLock).toHaveBeenCalledOnce();
  });
});
