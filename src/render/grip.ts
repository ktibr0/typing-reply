import type { Ctx2D, Pt } from './types';

type Grip = 'plain' | 'worker' | 'duel' | 'boss' | 'grandpa';

// Local +x points to the fingertip. The three curled fingers sit on the
// outside of the extended finger, mirrored for the other hand.
export function drawGrip(ctx: Ctx2D, tip: Pt, angle: number, side: number, kind: Grip,
  material: { fill: string; edge: string }) {
  const glove = kind === 'worker';
  const scale = glove ? 1.18 : kind === 'grandpa' ? 0.9 : 1;
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(angle);
  ctx.scale(scale, side * scale);
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.fillStyle = material.fill;
  ctx.strokeStyle = material.edge;
  ctx.beginPath();
  ctx.moveTo(-510, -25);
  ctx.bezierCurveTo(-360, -22, -245, -17, -200, -21);
  // The thumb is folded in alongside the palm, just below the first knuckle.
  ctx.bezierCurveTo(-173, -25, -158, -47, -134, -47);
  ctx.bezierCurveTo(-116, -47, -103, -39, -108, -25);
  ctx.bezierCurveTo(-104, -24, -98, -20, -93, -14);
  ctx.bezierCurveTo(-78, -2, -86, 7, -91, 16);
  ctx.bezierCurveTo(-75, 20, -74, 42, -97, 48);
  ctx.bezierCurveTo(-89, 62, -99, 78, -116, 77);
  ctx.bezierCurveTo(-115, 93, -128, 101, -151, 96);
  ctx.bezierCurveTo(-175, 91, -192, 79, -210, 77);
  ctx.lineTo(-510, 86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.moveTo(-108, -25);
  ctx.bezierCurveTo(-118, -31, -132, -30, -142, -24);
  for (const [x, y] of [[-91, 16], [-97, 48], [-116, 77]]) {
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 9, y - 3, x - 13, y, x - 24, y - 2);
  }
  ctx.stroke();
  const cuff = glove ? '#345652' : kind === 'grandpa' ? '#876448' : kind === 'boss' || kind === 'plain' ? '#2b3348'
    : side < 0 ? '#214b89' : '#932335';
  ctx.fillStyle = cuff;
  ctx.beginPath();
  ctx.moveTo(-213, -26);
  ctx.lineTo(-204, 82);
  ctx.lineTo(-510, 100);
  ctx.lineTo(-510, -45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = glove ? '#f0a64f' : '#fff1cb';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-222, -26);
  ctx.lineTo(-213, 82);
  ctx.stroke();
  ctx.restore();
}
