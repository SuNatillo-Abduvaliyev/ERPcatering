import { GoogleGenAI, Type } from '@google/genai';
import sharp from 'sharp';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);

export interface AnalyzedFoodPhoto {
  dishName: string;
  priceSom: number;
  tagline: string;
  badgeText: string;
  telegramCaption: string;
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatPriceUz(amount: number): string {
  return Math.max(0, Math.round(amount))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Parse optional dish name and price from Admin's photo caption (e.g. "Osh 45000", "KFC 38 000 so'm")
 */
export function parseCaptionHints(caption?: string): { dishHint?: string; priceHint?: number } {
  if (!caption || !caption.trim()) return {};
  const cleaned = caption
    .replace(/\/(?:video|menyu|menu|reklama)\b/gi, ' ')
    .replace(/\b(?:so['‘ʻ]?m|sum|сум|narxi|narx)\b/gi, ' ')
    .trim();

  // Match spaced or dotted price like "45 000", "45.000", "45000"
  const priceMatch = cleaned.match(/(\d{2,3}[\s.,]?\d{3}|\d{4,6})/);
  let priceHint: number | undefined;
  let dishPart = cleaned;

  if (priceMatch) {
    const numeric = parseInt(priceMatch[1].replace(/[\s.,]/g, ''), 10);
    if (numeric >= 5000 && numeric <= 5000000) {
      priceHint = numeric;
    }
    dishPart = cleaned.replace(priceMatch[0], ' ').replace(/[-–:|]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  return {
    dishHint: dishPart.length >= 2 ? dishPart : undefined,
    priceHint,
  };
}

/**
 * Analyze uploaded food photo via Gemini (gemini-4-hydrogen) to identify dish name & marketing copy
 */
export async function analyzeFoodPhotoWithGemini(
  ai: GoogleGenAI | null,
  imageBuffer: Buffer,
  mimeType: string,
  caption?: string
): Promise<AnalyzedFoodPhoto> {
  const hints = parseCaptionHints(caption);

  if (!ai || !process.env.GEMINI_API_KEY) {
    const fallbackDish = hints.dishHint || 'Maxsus Taom';
    const fallbackPrice = hints.priceHint || 45000;
    return {
      dishName: fallbackDish,
      priceSom: fallbackPrice,
      tagline: 'Yangi pishgan, issiq va mazali taom!',
      badgeText: 'ERTANGI SAVDO MENYUSI',
      telegramCaption: `🍽 <b>${fallbackDish}</b>\n💰 Narxi: <b>${formatPriceUz(fallbackPrice)} so‘m</b>\n🏢 <b>Osiyo Catering</b> — Buyurtma uchun bog‘laning!`,
    };
  }

  const prompt = `Siz "Osiyo Catering" (Toshkent) oshxonasining kreativ marketing va menyu dizayneri siz.
Admin ertangi savdo uchun ovqat rasmini yubordi. Rasmni tahlil qiling va mijozlarni jalb qiluvchi o'zbek tilidagi qisqa ma'lumot tayyorlang.
${hints.dishHint ? `Admin yozgan taom nomi: "${hints.dishHint}" (shu nomdan foydalaning).` : ''}
${hints.priceHint ? `Admin yozgan narx: ${hints.priceHint} so'm (shu narxdan foydalaning).` : 'Agar narx berilmagan bo‘lsa, Toshkent catering bozori uchun o‘rtacha real narx (masalan 35000 - 55000 oralig‘ida) tavsiya qiling.'}

Qoidalar:
- dishName: Qisqa va chiroyli taom nomi (maksimum 26 ta belgi, masalan "Bayramona Osh (Plov)" yoki "Tovuq Shashlik").
- priceSom: Butun son (so'mda).
- tagline: Mijoz ishtahasini ochadigan qisqa shior (maksimum 48 ta belgi).
- badgeText: Qisqa 2-3 so'zli ustki belgi (masalan "ERTANGI MAXSUS MENYU").`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: imageBuffer.toString('base64'),
          },
        },
        { text: prompt },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          dishName: { type: Type.STRING },
          priceSom: { type: Type.INTEGER },
          tagline: { type: Type.STRING },
          badgeText: { type: Type.STRING },
        },
        required: ['dishName', 'priceSom', 'tagline', 'badgeText'],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim());
  const dishName = (hints.dishHint || parsed.dishName || 'Maxsus Taom').slice(0, 32);
  const priceSom = hints.priceHint || (Number(parsed.priceSom) > 1000 ? Number(parsed.priceSom) : 45000);
  const tagline = (parsed.tagline || 'Yangi pishgan, issiq va mazali taom!').slice(0, 56);
  const badgeText = (parsed.badgeText || 'ERTANGI SAVDO MENYUSI').toUpperCase().slice(0, 30);

  return {
    dishName,
    priceSom,
    tagline,
    badgeText,
    telegramCaption:
      `🍽 <b>${dishName}</b>\n` +
      `✨ <i>${tagline}</i>\n` +
      `💰 Narxi: <b>${formatPriceUz(priceSom)} so‘m</b>\n` +
      `🏢 <b>Osiyo Catering</b> • Buyurtma uchun yozing!`,
  };
}

function buildMenuOverlaySvg(meta: AnalyzedFoodPhoto, width = 1080, height = 1350): string {
  const dish = escapeXml(meta.dishName);
  const price = escapeXml(`${formatPriceUz(meta.priceSom)} so'm`);
  const tagline = escapeXml(meta.tagline);
  const badge = escapeXml(meta.badgeText);

  const fontSizeDish = dish.length > 20 ? 54 : 66;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="topScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#090d16" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#090d16" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="bottomScrim" x2="0" y2="1" x1="0" y1="0">
      <stop offset="0%" stop-color="#090d16" stop-opacity="0"/>
      <stop offset="38%" stop-color="#090d16" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#060911" stop-opacity="0.97"/>
    </linearGradient>
    <linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#f59e0b"/>
      <stop offset="100%" stop-color="#fbbf24"/>
    </linearGradient>
  </defs>

  <!-- Scrims for editorial readability -->
  <rect x="0" y="0" width="${width}" height="320" fill="url(#topScrim)"/>
  <rect x="0" y="${height - 560}" width="${width}" height="560" fill="url(#bottomScrim)"/>

  <!-- Outer subtle golden frame -->
  <rect x="34" y="34" width="${width - 68}" height="${height - 68}" rx="32" fill="none" stroke="#f59e0b" stroke-opacity="0.55" stroke-width="3"/>

  <!-- Top Brand Pill Bar -->
  <rect x="70" y="72" width="440" height="76" rx="18" fill="#0f172a" fill-opacity="0.9" stroke="#f59e0b" stroke-width="2"/>
  <rect x="86" y="88" width="44" height="44" rx="11" fill="url(#goldGrad)"/>
  <text x="108" y="119" text-anchor="middle" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="22" font-weight="900" fill="#090d16">OC</text>
  <text x="148" y="109" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="23" font-weight="900" fill="#ffffff" letter-spacing="1.5">OSIYO CATERING</text>
  <text x="148" y="133" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="14" font-weight="700" fill="#fbbf24" letter-spacing="1">HALOL • MAZALI • TEZKOR</text>

  <!-- Top Right Badge -->
  <rect x="650" y="80" width="360" height="58" rx="16" fill="url(#goldGrad)"/>
  <text x="830" y="117" text-anchor="middle" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="19" font-weight="900" fill="#090d16" letter-spacing="1">${badge}</text>

  <!-- Bottom Editorial Menu Card -->
  <rect x="70" y="${height - 395}" width="${width - 140}" height="315" rx="28" fill="#0b1120" fill-opacity="0.92" stroke="#f59e0b" stroke-opacity="0.65" stroke-width="2.5"/>

  <!-- Dish Name -->
  <text x="115" y="${height - 300}" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="${fontSizeDish}" font-weight="900" fill="#ffffff">${dish}</text>

  <!-- Tagline -->
  <text x="115" y="${height - 245}" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="27" font-weight="600" fill="#cbd5e1">${tagline}</text>

  <!-- Divider -->
  <line x1="115" y1="${height - 210}" x2="${width - 115}" y2="${height - 210}" stroke="#334155" stroke-width="2"/>

  <!-- Price Block -->
  <rect x="115" y="${height - 185}" width="420" height="76" rx="18" fill="url(#goldGrad)"/>
  <text x="325" y="${height - 135}" text-anchor="middle" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="38" font-weight="900" fill="#090d16">${price}</text>

  <!-- Footer CTA on right of price -->
  <text x="${width - 115}" y="${height - 154}" text-anchor="end" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="22" font-weight="800" fill="#fbbf24">1 porsiya (Bittali / Setli)</text>
  <text x="${width - 115}" y="${height - 122}" text-anchor="end" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="21" font-weight="700" fill="#e2e8f0">+998 90 480 03 39</text>
</svg>`;
}

/**
 * Render a 1080x1350 branded menu card PNG from the uploaded food photo
 */
export async function createBrandedMenuPoster(
  photoBuffer: Buffer,
  meta: AnalyzedFoodPhoto
): Promise<Buffer> {
  const width = 1080;
  const height = 1350;
  const overlaySvg = Buffer.from(buildMenuOverlaySvg(meta, width, height));

  return sharp(photoBuffer)
    .rotate()
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .composite([{ input: overlaySvg, top: 0, left: 0 }])
    .png({ quality: 92 })
    .toBuffer();
}

/**
 * Render a smooth 7-second 1080x1350 MP4 creative marketing video with Ken Burns zoom + branded overlay
 */
export async function createMarketingVideo(
  photoBuffer: Buffer,
  meta: AnalyzedFoodPhoto
): Promise<Buffer> {
  const width = 1080;
  const height = 1350;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'osiyo-promo-'));
  const bgPath = path.join(tmpDir, 'bg.png');
  const overlayPath = path.join(tmpDir, 'overlay.png');
  const outMp4Path = path.join(tmpDir, 'promo.mp4');

  try {
    // Prepare high-res base image (slightly larger so zoompan stays crisp)
    await sharp(photoBuffer)
      .rotate()
      .resize(1440, 1800, { fit: 'cover', position: 'centre' })
      .png()
      .toFile(bgPath);

    // Prepare transparent branded overlay frame
    const overlaySvg = Buffer.from(buildMenuOverlaySvg(meta, width, height));
    await sharp({
      create: {
        width,
        height,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: overlaySvg, top: 0, left: 0 }])
      .png()
      .toFile(overlayPath);

    // Animate background with Ken Burns zoom + pan, overlay branding frame cleanly
    const filterComplex =
      `[0:v]zoompan=z='min(zoom+0.0012,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=175:s=${width}x${height}:fps=25,fade=t=in:st=0:d=0.4[bg];` +
      `[1:v]format=rgba[ov];` +
      `[bg][ov]overlay=0:0:shortest=1,format=yuv420p[v]`;

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-loop', '1', '-i', bgPath,
        '-loop', '1', '-i', overlayPath,
        '-filter_complex', filterComplex,
        '-map', '[v]',
        '-t', '7',
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '24',
        '-movflags', '+faststart',
        outMp4Path,
      ],
      { timeout: 60000 }
    );

    return await fs.readFile(outMp4Path);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
