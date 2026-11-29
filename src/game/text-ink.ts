import type Phaser from 'phaser';

export interface TextInk { left: number; top: number; right: number; bottom: number; empty: boolean }
const cache = new WeakMap<Phaser.GameObjects.Text, { signature: string; ink: TextInk }>();

/** Actual alpha bounds of the rendered glyphs/stroke, in Text local coordinates.
 * Cached per texture update; no per-frame GPU readback or baseline guess. */
export function textInk(text: Phaser.GameObjects.Text): TextInk {
  const canvas = text.canvas, w = canvas.width, h = canvas.height;
  const signature = [text.text, text.style.fontFamily, text.style.fontSize, text.style.fontStyle, text.style.strokeThickness,
    text.width, text.height, w, h, text.displayOriginX, text.displayOriginY].join('|');
  const prior = cache.get(text); if (prior?.signature === signature) return prior.ink;
  let left = w, right = -1, top = h, bottom = -1;
  if (w && h && text.text) {
    const pixels = text.context.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (pixels[(y * w + x) * 4 + 3]) {
      left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
  }
  const empty = right < 0;
  const ink = empty ? { left: 0, right: 0, top: 0, bottom: 0, empty } : {
    left: left * text.width / w - text.displayOriginX, right: right * text.width / w - text.displayOriginX,
    top: top * text.height / h - text.displayOriginY, bottom: bottom * text.height / h - text.displayOriginY, empty,
  };
  cache.set(text, { signature, ink }); return ink;
}

export function placeBottomCounter(text: Phaser.GameObjects.Text, cardHeight: number, cssUnit: number, innerInset = 8) {
  const ink = textInk(text);
  if (!ink.empty) text.setY(cardHeight / 2 - innerInset - 3.25 / cssUnit - ink.bottom * text.scaleY);
}
