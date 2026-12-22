export interface CardExportField {
  label: string;
  value: string;
  highlight?: 'gold' | 'green' | 'red' | 'default';
}

export interface ExportAcademyCardOptions {
  cardTitle?: string;
  cardSubtitle: string;
  memberCode: string;
  holderName: string;
  holderRoleLine?: string;
  photoUrl?: string;
  fields: CardExportField[];
  footerNote?: string;
  fileName: string;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / Math.max(1, img.height);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = Math.max(0, (img.height - sh) * 0.22);
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = (text || '—').trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && ctx.measureText(`${out}...`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function drawGoldSplatter(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const palette = ['#F5D06B', '#D4A843', '#FFF0B3', '#B8860B'];

  // Ambient soft corner gold glows
  const glowTR = ctx.createRadialGradient(width - 80, 70, 20, width - 80, 70, 420);
  glowTR.addColorStop(0, 'rgba(212, 168, 67, 0.22)');
  glowTR.addColorStop(1, 'rgba(212, 168, 67, 0)');
  ctx.fillStyle = glowTR;
  ctx.fillRect(0, 0, width, height);

  const glowBL = ctx.createRadialGradient(110, height - 80, 20, 110, height - 80, 420);
  glowBL.addColorStop(0, 'rgba(184, 134, 11, 0.2)');
  glowBL.addColorStop(1, 'rgba(184, 134, 11, 0)');
  ctx.fillStyle = glowBL;
  ctx.fillRect(0, 0, width, height);

  // Diagonal dashed metallic brush flick trails
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 208, 107, 0.2)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 16, 8, 26]);
  ctx.beginPath();
  ctx.moveTo(-10, 160);
  ctx.quadraticCurveTo(220, 90, 460, 180);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(width - 420, height - 90);
  ctx.quadraticCurveTo(width - 190, height - 180, width + 20, height - 110);
  ctx.stroke();
  ctx.restore();

  // Organic corner paint splashes
  const blobs = [
    { cx: 120, cy: 96, rx: 56, ry: 24, rot: -0.36, op: 0.34, c: '#D4A843' },
    { cx: 196, cy: 62, rx: 28, ry: 13, rot: 0.24, op: 0.44, c: '#F5D06B' },
    { cx: 70, cy: 205, rx: 38, ry: 16, rot: 0.65, op: 0.3, c: '#B8860B' },
    { cx: width - 115, cy: 112, rx: 62, ry: 24, rot: 0.3, op: 0.36, c: '#D4A843' },
    { cx: width - 210, cy: 68, rx: 26, ry: 12, rot: -0.28, op: 0.46, c: '#F5D06B' },
    { cx: width - 72, cy: 245, rx: 38, ry: 16, rot: -0.5, op: 0.28, c: '#B8860B' },
    { cx: width - 110, cy: height - 92, rx: 66, ry: 26, rot: -0.32, op: 0.35, c: '#D4A843' },
    { cx: width - 220, cy: height - 58, rx: 30, ry: 12, rot: 0.2, op: 0.45, c: '#F5D06B' },
    { cx: 165, cy: height - 88, rx: 52, ry: 20, rot: 0.42, op: 0.32, c: '#D4A843' },
    { cx: 295, cy: height - 48, rx: 28, ry: 11, rot: -0.22, op: 0.38, c: '#FFF0B3' },
  ];

  for (const b of blobs) {
    ctx.save();
    ctx.translate(b.cx, b.cy);
    ctx.rotate(b.rot);
    ctx.globalAlpha = b.op;
    ctx.fillStyle = b.c;
    ctx.beginPath();
    ctx.ellipse(0, 0, b.rx, b.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Fine deterministic scattered gold droplets & gold dust flecks
  for (let i = 0; i < 190; i += 1) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 1.7) * 24634.6345;
    const s3 = Math.sin(i * 39.425 + 4.3) * 19531.1234;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const r3 = s3 - Math.floor(s3);
    const x = r1 * width;
    const y = r2 * height;
    const edgeDist = Math.min(x / (width / 2), (width - x) / (width / 2), y / (height / 2), (height - y) / (height / 2));
    const radius = 1.6 + r3 * 6.5;
    const alpha = edgeDist < 0.45 ? 0.42 + r3 * 0.45 : 0.14 + r3 * 0.22;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export async function exportAcademyCardPng(options: ExportAcademyCardOptions): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed even if font readiness rejects
    }
  }

  const width = 1480;
  const height = 900;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('متصفحك لا يدعم تصدير صورة البطاقة');
  }

  const [logoImg, memberPhotoImg] = await Promise.all([
    loadImageSafe('/alboob-logo.png'),
    options.photoUrl ? loadImageSafe(options.photoUrl) : Promise.resolve(null),
  ]);

  // 1. Deep Obsidian Black Surface + Gold Paint Splatter
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, width, height, 34);
  ctx.clip();

  const cardGrad = ctx.createLinearGradient(0, 0, width, height);
  cardGrad.addColorStop(0, '#070708');
  cardGrad.addColorStop(0.5, '#121215');
  cardGrad.addColorStop(1, '#050506');
  ctx.fillStyle = cardGrad;
  ctx.fillRect(0, 0, width, height);

  drawGoldSplatter(ctx, width, height);

  // Faint Center Crest Watermark
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.06;
    drawCoverImage(ctx, logoImg, width * 0.5 - 175, height * 0.5 - 95, 350, 350);
    ctx.restore();
  }

  // Outer Metallic Gold Double Frame
  ctx.strokeStyle = '#D4A843';
  ctx.lineWidth = 4;
  drawRoundedRectPath(ctx, 14, 14, width - 28, height - 28, 26);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 208, 107, 0.38)';
  ctx.lineWidth = 1.5;
  drawRoundedRectPath(ctx, 26, 26, width - 52, height - 52, 20);
  ctx.stroke();

  // 2. Centered Top Prestige Header — Logo & Academy Name Prominently On Top
  const headerGrad = ctx.createLinearGradient(0, 26, 0, 192);
  headerGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  headerGrad.addColorStop(1, 'rgba(12, 12, 14, 0.3)');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(26, 26, width - 52, 166);

  // Measure title to center Logo + Academy Name cleanly as one cohesive lockup
  ctx.font = '900 48px Cairo, Tajawal, sans-serif';
  const academyTitle = 'أكاديمية البوب للفنون القتالية';
  const titleW = ctx.measureText(academyTitle).width;
  const logoSize = 104;
  const gapLogoTitle = 28;
  const totalLockupW = logoSize + gapLogoTitle + titleW;
  const lockupRight = width / 2 + totalLockupW / 2;
  const logoX = lockupRight - logoSize;
  const logoY = 52;

  if (logoImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(212, 168, 67, 0.5)';
    ctx.shadowBlur = 22;
    drawRoundedRectPath(ctx, logoX, logoY, logoSize, logoSize, 18);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#D4A843';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.clip();
    drawCoverImage(ctx, logoImg, logoX + 6, logoY + 6, logoSize - 12, logoSize - 12);
    ctx.restore();
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.shadowColor = 'rgba(212, 168, 67, 0.35)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#F5D06B';
  ctx.font = '900 48px Cairo, Tajawal, sans-serif';
  ctx.fillText(academyTitle, logoX - gapLogoTitle, 90);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(212, 168, 67, 0.9)';
  ctx.font = '800 20px Orbitron, "IBM Plex Mono", monospace';
  ctx.fillText('A L - B O O B   M A R T I A L   A R T S   A C A D E M Y', (lockupRight - logoSize - gapLogoTitle) - titleW / 2, 140);

  // Metallic Gold Divider Line
  const divGrad = ctx.createLinearGradient(60, 186, width - 60, 186);
  divGrad.addColorStop(0, 'rgba(212, 168, 67, 0)');
  divGrad.addColorStop(0.5, '#F5D06B');
  divGrad.addColorStop(1, 'rgba(212, 168, 67, 0)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(60, 184, width - 120, 3);

  ctx.fillStyle = 'rgba(212, 168, 67, 0.3)';
  ctx.fillRect(60, 192, width - 120, 1.5);

  // 3. LEFT SIDE: Gold-Framed Portrait Photo + Gold Barcode
  const photoX = 68;
  const photoY = 236;
  const photoW = 324;
  const photoH = 428;

  ctx.save();
  ctx.shadowColor = 'rgba(212, 168, 67, 0.32)';
  ctx.shadowBlur = 24;
  drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 18);
  ctx.fillStyle = '#141418';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#D4A843';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.clip();

  if (memberPhotoImg) {
    drawCoverImage(ctx, memberPhotoImg, photoX, photoY, photoW, photoH);
  } else {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(photoX, photoY, photoW, photoH);
    ctx.fillStyle = 'rgba(212, 168, 67, 0.25)';
    ctx.beginPath();
    ctx.arc(photoX + photoW / 2, photoY + 158, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(photoX + photoW / 2, photoY + 338, 114, Math.PI, 0);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#D4A843';
    ctx.font = '700 22px Cairo, Tajawal, sans-serif';
    ctx.fillText('بدون صورة', photoX + photoW / 2, photoY + photoH - 40);
  }
  ctx.restore();

  // Gold Electronic Barcode Strip on Black
  const barY = photoY + photoH + 26;
  ctx.save();
  drawRoundedRectPath(ctx, photoX, barY, photoW, 76, 12);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 168, 67, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  let curX = photoX + 20;
  const seedStr = `${options.memberCode}-ALBOOB-EGYPT`;
  for (let i = 0; i < 44; i += 1) {
    const codePoint = seedStr.charCodeAt(i % seedStr.length);
    const barW = ((codePoint + i) % 3) * 2 + 2;
    const gap = ((codePoint * 3 + i) % 2) * 2 + 2.5;
    if (curX + barW > photoX + photoW - 20) break;
    ctx.fillStyle = '#F5D06B';
    ctx.fillRect(curX, barY + 14, barW, 48);
    curX += barW + gap;
  }
  ctx.restore();

  // 4. RIGHT SIDE: Name + Details + Huge Glowing Electronic ID Number
  const rightEdge = width - 68;
  const leftBound = photoX + photoW + 56;
  const bodyW = rightEdge - leftBound;

  // Name
  ctx.textAlign = 'right';
  ctx.fillStyle = '#D4A843';
  ctx.font = '700 22px Cairo, Tajawal, sans-serif';
  ctx.fillText('الاسم', rightEdge, 266);

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 10;
  ctx.font = '900 54px Cairo, Tajawal, sans-serif';
  ctx.fillText(truncateTextToWidth(ctx, options.holderName, bodyW), rightEdge, 328);
  ctx.restore();

  // Gold Hairline Divider
  ctx.strokeStyle = 'rgba(212, 168, 67, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(leftBound, 382);
  ctx.lineTo(rightEdge, 382);
  ctx.stroke();

  // Details Grid
  const visibleFields = options.fields.slice(0, 4);
  const cols = visibleFields.length === 1 ? 1 : 2;
  const colGap = 38;
  const colW = cols === 1 ? bodyW : (bodyW - colGap) / 2;
  const rowHeight = 114;
  const gridStartY = 414;

  for (let idx = 0; idx < visibleFields.length; idx += 1) {
    const field = visibleFields[idx];
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const cellRight = col === 0 ? rightEdge : leftBound + colW;
    const cellLeft = col === 0 ? rightEdge - colW : leftBound;
    const cellY = gridStartY + row * rowHeight;

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(212, 168, 67, 0.88)';
    ctx.font = '700 22px Cairo, Tajawal, sans-serif';
    ctx.fillText(truncateTextToWidth(ctx, field.label, colW - 8), cellRight, cellY + 24);

    const valColor =
      field.highlight === 'green'
        ? '#34D399'
        : field.highlight === 'red'
          ? '#F87171'
          : field.highlight === 'gold'
            ? '#F5D06B'
            : '#FFFFFF';

    ctx.fillStyle = valColor;
    ctx.font = '800 34px Cairo, "Chakra Petch", sans-serif';
    ctx.fillText(truncateTextToWidth(ctx, field.value, colW - 8), cellRight, cellY + 70);

    ctx.strokeStyle = 'rgba(212, 168, 67, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cellLeft, cellY + rowHeight - 10);
    ctx.lineTo(cellRight, cellY + rowHeight - 10);
    ctx.stroke();
  }

  // 5. Huge Glowing Electronic ID Number Panel
  const idStripY = height - 228;
  ctx.save();
  drawRoundedRectPath(ctx, leftBound, idStripY, bodyW, 156, 20);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
  ctx.fill();
  ctx.strokeStyle = '#D4A843';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D4A843';
  ctx.font = '700 22px Cairo, Tajawal, sans-serif';
  ctx.fillText(options.cardSubtitle, rightEdge - 28, idStripY + 38);

  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(245, 208, 107, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#F5D06B';
  ctx.font = '900 54px Orbitron, "Chakra Petch", "IBM Plex Mono", monospace';
  ctx.fillText(
    truncateTextToWidth(ctx, options.memberCode.split('').join(' '), bodyW - 44),
    leftBound + bodyW / 2,
    idStripY + 104
  );
  ctx.restore();

  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = options.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
