import Phaser from 'phaser';
import type { CardMaterialState } from './special-card-state';

/** Layered card treatment; all children share the real face/drag/flip transform. */
export class SpecialCardMaterial {
  readonly base: Phaser.GameObjects.Container;
  readonly overlay: Phaser.GameObjects.Container;
  private paper: Phaser.GameObjects.Image;
  private edges: Phaser.GameObjects.Graphics;
  private rope: Phaser.GameObjects.Image;
  private booster: Phaser.GameObjects.Image;
  private marks: { icon: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }[];
  private icePlate: Phaser.GameObjects.Arc;
  private state?: CardMaterialState;
  private cssUnit = 1;
  private band?: number;
  private bandSide = 0;
  private signature = '';
  active = false;

  constructor(private scene: Phaser.Scene, private w: number, private h: number) {
    this.paper = scene.add.image(0, 0, 'art-card-frozen').setDisplaySize(w, h).setVisible(false);
    this.edges = scene.add.graphics();
    this.base = scene.add.container(0, 0, [this.paper, this.edges]);
    this.rope = scene.add.image(0, h / 2 - 36, 'art-rope-special').setDisplaySize(w - 12, 29).setVisible(false);
    this.booster = scene.add.image(0, 0, 'art-magnet-special').setDisplaySize(79, 79).setVisible(false);
    this.marks = Array.from({ length: 4 }, () => ({
      icon: scene.add.image(0, 0, 'art-key').setDisplaySize(29, 29).setVisible(false),
      label: scene.add.text(0, 0, '', { fontFamily: 'Nunito, Arial', fontStyle: 'bold', fontSize: '26px', color: '#284b58',
        stroke: '#fff7e9', strokeThickness: 3 }).setOrigin(.5).setVisible(false),
    }));
    this.icePlate = scene.add.circle(0, -h / 2 + 25, 18, 0xd9f1f7).setStrokeStyle(1.5, 0x5298b5).setVisible(false);
    this.overlay = scene.add.container(0, 0, [this.rope, this.booster, this.icePlate, ...this.marks.flatMap(m => [m.icon, m.label])]);
  }

  get bandMode() { return this.band !== undefined; }
  setExposedBand(height?: number, side = 0) {
    if (height === this.band && side === this.bandSide) return;
    this.band = height; this.bandSide = side;
    if (this.state) this.update(this.state, this.cssUnit);
  }

  update(state: CardMaterialState, cssUnit: number) {
    this.state = state; this.cssUnit = cssUnit;
    const signature = JSON.stringify([state, Math.round(cssUnit * 100), this.band,this.bandSide]);
    if (signature === this.signature) return;
    this.signature = signature;
    const { w, h, edges } = this;
    this.active = Boolean(state.ice || state.bound || state.scissors || state.key || state.locked || state.gold || state.order || state.puzzle || state.booster);
    this.paper.setVisible(Boolean(state.ice || state.gold));
    if (this.paper.visible) this.paper.setTexture(state.ice ? 'art-card-frozen' : 'art-card-golden').setDisplaySize(w, h);
    edges.clear();
    const rim = (color: number, width = 3) => edges.lineStyle(width, color, .9).strokeRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 12);
    if (state.locked) rim(0x79445c, 4);
    if (state.gold && state.ice) rim(0xbf8c38);
    if (state.order) {
      rim(0x4b8079, 2);
      for (let n = 0; n < 3; n++) edges.fillStyle(n < (state.order < 0 ? 1 : state.order) ? 0x417a72 : 0xc3d4c9)
        .fillRoundedRect(-w / 2 + 7, -18 + n * 14, 5, 8, 2);
    }
    if (state.puzzle) {
      rim(0x548c86, 2);
      // A restrained interlocking seam, below the real split illustration.
      const y = state.puzzle === 'top' ? 25 : -25;
      edges.lineStyle(2, 0x79aaa3, .9).beginPath().moveTo(-w / 2 + 6, y).lineTo(-10, y)
        .lineTo(-10, y - 7).lineTo(10, y - 7).lineTo(10, y).lineTo(w / 2 - 6, y).strokePath();
    }
    if (state.bound) {
      for (const x of [-w / 2 + 10, w / 2 - 10]) {
        edges.lineStyle(6, 0x956237).lineBetween(x, -h / 2 + 10, x, h / 2 - 12)
          .lineStyle(2, 0xe7b879).lineBetween(x - 1, -h / 2 + 10, x - 1, h / 2 - 12);
      }
    }
    this.rope.setVisible(state.bound && !this.bandMode).setY(h / 2 - (state.ice ? 58 : 54)).setDisplaySize(w - 12, state.ice ? 18 : 22);
    this.booster.setVisible(Boolean(state.booster) && !this.bandMode);
    if (state.booster) this.booster.setTexture(state.booster === 'magnet' ? 'art-magnet-special' : 'art-hammer-special').setDisplaySize(79, 79);
    const slots: { icon?: string; text?: string; color?: string; kind?: string }[] = [];
    if (state.ice) slots.push({ text: String(state.ice), color: '#184d65' });
    if (state.locked) slots.push({ icon: 'lock', text: `${state.locked.count}/${state.locked.goal}`, color: '#663d58' });
    if (state.key) slots.push({ icon: 'key', text: state.key > 1 ? String(state.key) : undefined });
    if (state.scissors) slots.push({ icon: 'scissors-special' });
    if (state.gold) slots.push({ text: `✦${state.gold > 1 ? state.gold : ''}`, color: '#785018' });
    if (state.order) slots.push({ text: state.order < 0 ? 'По порядку ↑' : `№${state.order}`, color: '#285a54', kind: 'order' });
    if (state.puzzle) slots.push({ text: state.puzzle === 'top' ? 'Верх' : 'Низ', color: '#32675f' });
    if (this.bandMode && !slots.length && state.bound) slots.push({ icon: 'rope-special' });
    if (this.bandMode && !slots.length && state.booster) slots.push({ icon: state.booster === 'magnet' ? 'magnet-special' : 'hammer-special' });
    let visible = slots.slice(0, 4);
    if (this.bandMode) {
      const chosen = slots.find(slot => slot.kind === 'order') ?? slots[0];
      visible = chosen ? [{ ...chosen, text: chosen.kind === 'order' ? state.order < 0 ? '№' : String(state.order) :
        chosen.icon ? undefined : state.puzzle ? state.puzzle === 'top' ? '↑' : '↓' : chosen.text }] : [];
    }
    const step = (w - 12) / Math.max(1, visible.length);
    this.marks.forEach((mark, n) => {
      const data = visible[n], x = this.bandMode ? this.bandSide ? this.bandSide*(w/2-this.band!/2) : -w / 2 + 24 : (n - (visible.length - 1) / 2) * step,
        y = -h / 2 + (this.bandSide ? 22 : this.bandMode ? this.band! / 2 : 25);
      mark.icon.setVisible(Boolean(data?.icon)); mark.label.setVisible(Boolean(data?.text));
      if (!data) return;
      const font = Math.max(24, Math.min(32, 10 / cssUnit));
      const size = this.bandMode ? Math.max(8, Math.min(28, this.band! - 8)) : 30;
      if (data.icon) mark.icon.setTexture(`art-${data.icon}`).setPosition(x + (data.text ? -13 : 0), y).setDisplaySize(size, size);
      if (data.text) {
        mark.label.setText(data.text).setFontSize(font).setColor(data.color ?? '#284b58').setScale(1).setPosition(x + (data.icon ? 16 : 0), y);
        mark.label.setScale(Math.min(1, ((this.bandMode ? 30 : step) - (data.icon ? 28 : 4)) / Math.max(1, mark.label.width),
          this.bandMode ? Math.max(1, this.band! - 8) / Math.max(1, mark.label.height) : 1));
      }
    });
    // The ice layer is already visible on the entire card; its remaining count
    // gets a small blue medallion rather than a second full-width text banner.
    this.icePlate.setVisible(Boolean(state.ice) && (!this.bandMode || !state.order));
    if (this.icePlate.visible) this.icePlate.setPosition(this.bandMode ? this.bandSide ? this.bandSide*(w/2-this.band!/2) : -w / 2 + 24 : -(visible.length - 1) / 2 * step,
      -h / 2 + (this.bandSide ? 22 : this.bandMode ? this.band! / 2 : 25)).setRadius(this.bandMode ? Math.max(4, Math.min(16, (this.band! - 6) / 2)) : 18);
  }
}
