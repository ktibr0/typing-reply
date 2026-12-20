import type { Ctx2D, Pt } from './types';

// Each chip has a greasy core, long branching fractures and a thin reflective lip.
const fractures = [
  [[328,452],[309,441],[301,444],[264,415],[252,416],[224,395]],
  [[301,444],[296,456],[281,461],[269,483]],
  [[328,452],[338,431],[336,419],[367,377]],
  [[328,452],[357,458],[368,447],[391,445]],
  [[328,452],[347,467],[345,484],[372,512]],
  [[345,484],[357,482],[389,497]],
  [[328,452],[318,470],[303,475],[297,500],[280,513]],
  [[328,452],[293,430],[280,426]],
  [[312,443],[322,438],[337,443],[343,455],[337,464],[321,465],[312,443]],
  [[12,483],[19,457],[15,448],[39,412],[38,385]],
  [[12,483],[42,456],[55,456],[78,427],[99,421]],
  [[42,456],[42,437],[31,427]],
  [[12,483],[23,494],[19,505],[29,511]],
  [[12,483],[5,518],[10,555],[3,566]],
  [[12,483],[27,479],[34,488],[66,492],[79,505]],
  [[0,473],[12,483],[0,495]],
  [[374,604],[359,592],[345,596],[323,579],[286,586]],
  [[374,604],[350,632],[354,645],[337,668],[337,707],[310,724],[305,770]],
  [[354,645],[344,639],[310,653]],
  [[374,604],[378,643],[371,671],[389,704]],
  [[374,604],[384,586],[380,564],[391,549]],
];

export function drawGlass(ctx: Ctx2D, wiped: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, 390, 844, 46);
  ctx.clip();
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [x, y] of [[328,452], [12,483], [374,604]]) {
    const grease = ctx.createRadialGradient(x, y, 2, x, y, 28);
    grease.addColorStop(0, '#30230dea');
    grease.addColorStop(0.35, '#50381e60');
    grease.addColorStop(1, '#73461f00');
    ctx.fillStyle = grease;
    ctx.fillRect(x - 28, y - 28, 56, 56);
  }
  for (const [offset, color, width] of [[1.4, '#ffffffda', 1.8], [0, '#352817dc', 1.75]] as const) {
    for (const line of fractures) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      line.forEach(([x, y], i) => {
        if (i) ctx.lineTo(x + offset, y + offset);
        else ctx.moveTo(x + offset, y + offset);
      });
      ctx.lineWidth = line.length > 4 ? width : width * 0.63;
      ctx.stroke();
    }
  }
  // The rag lifts the greasy fingerprint but can't fix the glass.
  ctx.globalAlpha = 0.5 * (1 - wiped);
  ctx.strokeStyle = '#6f4a1b';
  ctx.translate(228, 502);
  ctx.rotate(-0.49);
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 3 + i * 2.3, 5 + i * 3, 0, 0.5 + i * 0.15, 5.9);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawRag(ctx: Ctx2D, tip: Pt, u: number, px: number) {
  if (u < 0.13 || u > 0.88) return;
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(-0.2 + 0.25 * Math.sin(17 * u));
  ctx.shadowColor = '#20140650';
  ctx.shadowBlur = 7 * px;
  ctx.shadowOffsetY = 4 * px;
  ctx.beginPath();
  ctx.moveTo(-63, -32);
  ctx.lineTo(31, -51);
  ctx.lineTo(54, 25);
  ctx.lineTo(16, 54);
  ctx.lineTo(-38, 48);
  ctx.closePath();
  ctx.fillStyle = '#346463';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#183e41';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-63, -32);
  ctx.lineTo(-19, -56);
  ctx.lineTo(40, -41);
  ctx.lineTo(45, 28);
  ctx.lineTo(-29, 42);
  ctx.closePath();
  ctx.fillStyle = '#79b5aa';
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = '#e3ead7';
  ctx.beginPath();
  ctx.moveTo(-27, 35);
  ctx.lineTo(-56, -30);
  ctx.lineTo(-19, -50);
  ctx.lineTo(35, -37);
  ctx.stroke();
  ctx.fillStyle = '#4538128a';
  for (const [x, y, r] of [[-29,-18,11], [-20,-24,8], [-15,-35,3], [-28,0,4], [28,-21,6]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
