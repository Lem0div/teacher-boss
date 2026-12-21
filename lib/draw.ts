// 로비와 전투 화면이 같이 쓰는 캔버스 그리기 도우미

let fontFamily = '';
// 페이지 폰트(Jua)를 캔버스에서도 쓰기 위해 body 의 font-family 를 읽어온다
export function font(size: number) {
  if (!fontFamily && typeof document !== 'undefined') fontFamily = getComputedStyle(document.body).fontFamily;
  return `${size}px ${fontFamily || 'sans-serif'}`;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 10, alpha = 0.62) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = `rgba(8,16,13,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// 분필 글씨 느낌의 외곽선 텍스트
export function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color = '#fff',
  align: CanvasTextAlign = 'center',
  outline = 3
) {
  ctx.font = font(size);
  ctx.textAlign = align;
  if (outline) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// 칠판 바닥: 초록 칠판 + 옅은 분필 격자 + 가장자리 어둡게
export function chalkboard(ctx: CanvasRenderingContext2D, W: number, H: number, tint?: string) {
  ctx.fillStyle = '#1a3a30';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let x = 50; x < W; x += 50) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 50; y < H; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }
  // 지워진 분필 자국
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  ctx.beginPath();
  ctx.ellipse(W * 0.28, H * 0.62, 180, 50, -0.2, 0, Math.PI * 2);
  ctx.ellipse(W * 0.74, H * 0.3, 140, 40, 0.15, 0, Math.PI * 2);
  ctx.fill();
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, W, H);
  }
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.9);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// 플레이어: 직업 색 원 + 직업 아이콘
export function avatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  icon: string,
  me: boolean
) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.9, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = me ? 2.5 : 1.5;
  ctx.strokeStyle = me ? '#fff' : 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (icon) {
    ctx.font = `${Math.round(r * 1.05)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, x, y + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

// 이름표 (둥근 알약 모양)
export function nameTag(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, color: string) {
  ctx.font = font(12);
  const w = ctx.measureText(name).width + 12;
  roundRect(ctx, x - w / 2, y - 12, w, 16, 8);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(name, x, y);
}
