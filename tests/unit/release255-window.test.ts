import { expect, it } from 'vitest';
import { projectWindowInsets, type WindowGeometry } from '../../src/platform/window';

const full: WindowGeometry = {
  left: 0, top: 66, right: 0, bottom: 66, webX: 0, webY: 0,
  webWidth: 1080, webHeight: 2340, windowWidth: 1080, windowHeight: 2340,
  barsVisible: false, imeVisible: false,
};
const viewport = { width: 360, height: 780 };

it('projects physical cutout and gesture insets once in the fractional WebView space', () => {
  expect(projectWindowInsets(full, viewport)?.root).toEqual({ top: 22, bottom: 22, left: 0, right: 0 });
  const fractional = { ...full, top: 0, bottom: 130, windowHeight: 2400, webHeight: 2400 };
  const css = { width: 392, height: 872 };
  const projected = projectWindowInsets(fractional, css)?.root;
  expect(projected?.bottom).toBe(49);
  expect(Math.floor((css.height - projected!.bottom) * fractional.webWidth / css.width)).toBeLessThanOrEqual(2270);
});

it('intersects the app without applying native offsets or centred margins a second time', () => {
  const partial = { ...full, webY: 66, webHeight: 2208 };
  expect(projectWindowInsets(partial, { width: 360, height: 736 })?.root).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  expect(projectWindowInsets({ ...full, imeVisible: true, webHeight: 1300 },
    { width: 360, height: 433.33 })?.root.bottom).toBe(0);
  const side = { ...full, left: 132, right: 90 };
  expect(projectWindowInsets(side, viewport, { left: 39.5, right: 320 })).toEqual({
    root: { top: 22, bottom: 22, left: 44, right: 30 }, app: { left: 4.5, right: 0 },
  });
});

it('rejects invalid or disjoint bounds and preserves transient bar geometry', () => {
  expect(projectWindowInsets({ ...full, webWidth: 0 }, viewport)).toBeUndefined();
  expect(projectWindowInsets({ ...full, left: 540 }, viewport, { left: 0, right: 160 })).toBeUndefined();
  expect(projectWindowInsets({ ...full, barsVisible: true }, viewport)).toEqual(projectWindowInsets(full, viewport));
});
