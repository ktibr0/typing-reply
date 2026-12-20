import type { Ctx2D, Pt } from './types';

// Local +y follows the wrist down from the contact point. The left thumb faces right.
export function drawLimb(ctx: Ctx2D, kind: 'cat' | 'mittens', side: number, base: Pt, touch: Pt, press: number, px: number) {
  ctx.save();
  ctx.translate(touch.x, touch.y);
  const tilt = Math.atan2(touch.x - base.x, base.y - touch.y);
  ctx.rotate(tilt * 0.78);
  ctx.scale(-side * (1 + 0.055 * press), 1 - 0.045 * press);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(36,21,12,.30)';
  ctx.shadowBlur = (13 - 9 * press) * px;
  ctx.shadowOffsetY = (11 - 8 * press) * px;
  if (kind === 'cat') tabby(ctx);
  else mitten(ctx);
  ctx.restore();
}

function shade(ctx: Ctx2D, width: number, colors: string[]) {
  const gradient = ctx.createLinearGradient(-width, 0, width, 0);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

function tabby(c: Ctx2D) {
  // Continuous silhouette, including four toes seen from above.
  c.beginPath();
  c.moveTo(-44, 500);
  c.bezierCurveTo(-44, 285, -25, 115, -29, 66);
  c.bezierCurveTo(-30, 50, -43, 42, -42, 21);
  c.bezierCurveTo(-42, 8, -35, -2, -24, 1);
  c.bezierCurveTo(-20, -11, -7, -13, -1, -6);
  c.bezierCurveTo(6, -14, 20, -10, 23, 1);
  c.bezierCurveTo(35, -2, 43, 9, 41, 24);
  c.bezierCurveTo(40, 42, 29, 52, 28, 68);
  c.bezierCurveTo(26, 132, 44, 337, 44, 500);
  c.closePath();
  c.fillStyle = shade(c, 42, ['#ab5925', '#e38637', '#ffb65c', '#f7a048', '#bf692c']);
  c.fill();
  c.shadowColor = 'transparent';
  c.strokeStyle = '#85451f';
  c.lineWidth = 1.65;
  c.stroke();
  c.save();
  c.clip();
  // Broken tabby rings, tapering from alternate edges.
  for (let i = 0; i < 13; i++) {
    c.save();
    c.translate(0, 60 + i * 22);
    c.scale(i % 2 ? -1 : 1, 1);
    c.fillStyle = i % 3 ? '#aa5221' : '#91451f';
    c.beginPath();
    c.moveTo(-45, -11);
    c.quadraticCurveTo(-10, -9, 12 + i % 3 * 5, 6);
    c.quadraticCurveTo(0, 3, -13, 4);
    c.lineTo(-7, 9);
    c.quadraticCurveTo(-20, 4, -43, 10);
    c.fill();
    c.restore();
  }
  // White sock. The short fur feathers towards the wrist.
  c.fillStyle = shade(c, 42, ['#d29d6c', '#ffebc6', '#fff8e6', '#ffebc6', '#daa775']);
  c.beginPath();
  c.moveTo(-50, -20);
  c.lineTo(-50, 36);
  for (let x = -44; x <= 48; x += 6) {
    const y = 49 - x * x / 110 + 3 * Math.sin(x / 8);
    c.lineTo(x, y);
    c.lineTo(x + 2, y + 4);
  }
  c.lineTo(50, -20);
  c.fill();
  c.lineWidth = 1.9;
  for (const [x, y, curl] of [[-24, 1, 3], [-1, -6, 1], [23, 1, -3]] as const) {
    const seam = c.createLinearGradient(x, y, x, y + 27);
    seam.addColorStop(0, '#9d623a');
    seam.addColorStop(1, 'rgba(151,94,44,0)');
    c.strokeStyle = seam;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + curl * 2, y + 9, x + curl, y + 27);
    c.stroke();
  }
  c.lineWidth = 1.15;
  for (let i = 0; i < 94; i++) {
    const x = 33 * Math.sin(17 * i);
    const y = 27 + (i * 43) % 191;
    c.strokeStyle = i % 3 ? '#fff1cc50' : '#80380333';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x * 1.06, y + 3 + i % 5);
    c.stroke();
  }
  c.restore();
}

function mitten(c: Ctx2D) {
  // Sleeve ends at a ribbed cuff. The thumb and four-finger pocket form a single outline.
  c.fillStyle = shade(c, 52, ['#132537', '#34506a', '#425f75', '#1c3548']);
  c.beginPath();
  c.moveTo(-38, 118);
  c.quadraticCurveTo(-55, 144, -56, 500);
  c.lineTo(56, 500);
  c.quadraticCurveTo(53, 142, 36, 118);
  c.fill();
  c.beginPath();
  c.moveTo(-32, 122);
  c.bezierCurveTo(-35, 101, -51, 61, -46, 26);
  c.bezierCurveTo(-40, -20, 23, -25, 34, 15);
  c.bezierCurveTo(39, 31, 33, 54, 37, 55);
  c.bezierCurveTo(42, 57, 48, 28, 65, 36);
  c.bezierCurveTo(86, 47, 60, 85, 49, 94);
  c.quadraticCurveTo(33, 106, 31, 122);
  c.closePath();
  c.fillStyle = shade(c, 56, ['#77172f', '#af1f3a', '#d73747', '#bd213c', '#941931']);
  c.fill();
  c.shadowColor = 'transparent';
  c.lineWidth = 2;
  c.strokeStyle = '#73142c';
  c.stroke();
  c.save();
  c.clip();
  c.lineWidth = 1.35;
  c.strokeStyle = '#ffb09744';
  c.beginPath();
  for (let y = -8; y < 115; y += 6) {
    for (let x = -47; x < 75; x += 5) {
      c.moveTo(x, y);
      c.lineTo(x + 1.5, y + 3);
      c.lineTo(x + 3, y);
    }
  }
  c.stroke();
  c.strokeStyle = '#ffeed2';
  c.lineWidth = 3.2;
  c.save();
  c.translate(-5, 52);
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -26);
    c.moveTo(-5, -20);
    c.lineTo(0, -14);
    c.lineTo(5, -20);
    c.stroke();
  }
  c.restore();
  for (const y of [86, 98]) {
    c.beginPath();
    c.moveTo(-48, y);
    c.quadraticCurveTo(-6, y + 6, 38, y);
    c.stroke();
  }
  c.restore();
  c.fillStyle = shade(c, 39, ['#6c132b', '#a81e38', '#c12b40', '#82142a']);
  c.strokeStyle = '#701329';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(-39, 107, 76, 33, 7);
  c.fill();
  c.stroke();
  for (let x = -33; x < 35; x += 5) {
    c.fillStyle = '#f878684f';
    c.fillRect(x, 110, 2, 26);
    c.fillStyle = '#4d07244d';
    c.fillRect(x + 2, 110, 1.5, 26);
  }
}
