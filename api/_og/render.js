// Vẽ ảnh xem trước (Open Graph, 1200×630) cho link thiệp: tên người nhận, người gửi, ảnh đại diện.
// Chữ được đổi thành đường vẽ (SVG path) bằng opentype.js với font đóng gói sẵn, nên không phụ
// thuộc font cài trên máy chủ (môi trường Vercel gần như không có font, nhất là tiếng Việt).
const fs = require("fs");
const path = require("path");
const opentype = require("opentype.js");
const sharp = require("sharp");

const W = 1200;
const H = 630;
const BRANCH_W = 230;
const IMG_DIR = path.join(__dirname, "..", "..", "assets", "img");

let fonts;
function loadFonts() {
  if (!fonts) {
    const load = (file) => {
      const buf = fs.readFileSync(path.join(__dirname, file));
      return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    };
    fonts = {
      script: load("DancingScript-Bold.ttf"),
      serif: load("Lora-SemiBold.ttf"),
      italic: load("Lora-SemiBoldItalic.ttf"),
    };
  }
  return fonts;
}

let art;
async function loadArt() {
  if (!art) {
    const bg = await sharp(path.join(IMG_DIR, "bg.jpg")).resize(W, H, { fit: "cover" }).toBuffer();
    const branchH = Math.round((BRANCH_W * 427) / 584);
    const branch = await sharp(path.join(IMG_DIR, "den_long.png")).resize(BRANCH_W, branchH).png().toBuffer();
    const branchFlip = await sharp(branch).flop().png().toBuffer();
    const lion = await sharp(path.join(IMG_DIR, "dragon.png")).resize({ height: 380 }).png().toBuffer();
    const lionMeta = await sharp(lion).metadata();
    art = { bg, branch, branchFlip, branchH, lion, lionW: lionMeta.width, lionH: lionMeta.height };
  }
  return art;
}

// Bỏ ký tự font không có (emoji...) để không hiện ô vuông
function fitChars(font, text) {
  return Array.from(String(text || "").normalize("NFC"))
    .filter((ch) => ch === " " || font.charToGlyphIndex(ch) > 0)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function measure(font, text, size, spacing) {
  if (!spacing) return font.getAdvanceWidth(text, size, { kerning: true });
  let w = 0;
  for (const ch of text) w += font.getAdvanceWidth(ch, size) + spacing;
  return w - spacing;
}

// Trả về path data của dòng chữ, căn giữa tại cx
function textPath(font, text, size, cx, y, spacing) {
  const width = measure(font, text, size, spacing);
  let x = cx - width / 2;
  if (!spacing) return font.getPath(text, x, y, size, { kerning: true }).toPathData(2);
  let d = "";
  for (const ch of text) {
    d += font.getPath(ch, x, y, size).toPathData(2);
    x += font.getAdvanceWidth(ch, size) + spacing;
  }
  return d;
}

// Cỡ chữ lớn nhất (≤ max) để dòng chữ vừa maxWidth
function fitSize(font, text, maxWidth, max, min) {
  let size = max;
  while (size > min && measure(font, text, size) > maxWidth) size -= 2;
  return size;
}

const SALUTE = { friend: "Thân gửi", family: "Kính gửi", love: "Gửi người thương", boss: "Kính gửi", teacher: "Kính gửi" };

function escapeXml(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);
}

function upcomingTetYear(now = new Date()) {
  return now.getMonth() >= 2 ? now.getFullYear() + 1 : now.getFullYear();
}

function canChiOf(year) {
  const can = ["Canh", "Tân", "Nhâm", "Quý", "Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ"];
  const chi = ["Thân", "Dậu", "Tuất", "Hợi", "Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi"];
  return `${can[year % 10]} ${chi[year % 12]}`;
}

/**
 * @param {{to?: string, from?: string, rel?: string, avatar?: Buffer|null, year?: number}} opts
 * @returns {Promise<Buffer>} ảnh JPEG 1200×630
 */
async function renderOgImage(opts = {}) {
  const f = loadFonts();
  const a = await loadArt();
  const year = opts.year || upcomingTetYear();
  const canChi = canChiOf(year);

  // Cột trái: ảnh đại diện tròn (nếu có) hoặc lân; cột phải: chữ
  const leftCx = 285;
  const textCx = 745;
  const textW = 680;

  const to = fitChars(f.script, opts.to).slice(0, 40);
  const from = fitChars(f.italic, opts.from).slice(0, 40);
  const salute = SALUTE[opts.rel] || SALUTE.friend;

  const kicker = `THIỆP CHÚC XUÂN · ${canChi.toUpperCase()} ${year}`;
  const parts = [];
  const shadowed = [];

  shadowed.push({ d: textPath(f.serif, kicker, 21, textCx, 150, 3), fill: "#ffe2a6" });
  shadowed.push({ d: textPath(f.script, "Chúc Mừng Năm Mới", 88, textCx, 250), fill: "url(#gold)" });

  if (to) {
    shadowed.push({ d: textPath(f.italic, salute, 32, textCx, 318), fill: "#ffeccc" });
    const size = fitSize(f.script, to, textW - 40, 120, 54);
    shadowed.push({ d: textPath(f.script, to, size, textCx, 432), fill: "url(#gold)" });
  } else {
    shadowed.push({ d: textPath(f.italic, "An khang thịnh vượng", 40, textCx, 340), fill: "#ffeccc" });
    shadowed.push({ d: textPath(f.italic, "Vạn sự như ý", 40, textCx, 400), fill: "#ffeccc" });
  }
  if (from) {
    const fromSize = fitSize(f.italic, `từ ${from}`, textW - 80, 30, 20);
    shadowed.push({ d: textPath(f.italic, `— từ ${from} —`, fromSize, textCx, 498), fill: "#ffd98a" });
  }

  // Nút "Mở thiệp" giả ở chân ảnh để người nhận biết cần bấm vào
  const cta = "Chạm để mở thiệp · pháo hoa & nhạc Tết";
  const ctaW = measure(f.serif, cta, 22) + 64;
  parts.push(
    `<rect x="${textCx - ctaW / 2}" y="532" width="${ctaW}" height="50" rx="25" fill="#7a1010" fill-opacity="0.85" stroke="#f5c96b" stroke-width="2"/>`,
    `<path d="${textPath(f.serif, cta, 22, textCx, 565)}" fill="#ffe9b8"/>`
  );

  const hasAvatar = !!opts.avatar;
  const ring = hasAvatar
    ? `<circle cx="${leftCx}" cy="330" r="138" fill="none" stroke="url(#goldH)" stroke-width="10"/>
       <circle cx="${leftCx}" cy="330" r="152" fill="none" stroke="#f5c96b" stroke-opacity="0.45" stroke-width="2"/>`
    : `<ellipse cx="${leftCx}" cy="${330 + a.lionH / 2 - 8}" rx="${a.lionW * 0.45}" ry="16" fill="#000" fill-opacity="0.35" filter="url(#blur)"/>`;

  const defs = `<defs>
    <radialGradient id="vig" cx="0.55" cy="0.45" r="0.85">
      <stop offset="0" stop-color="#6b0d0d" stop-opacity="0.55"/>
      <stop offset="0.6" stop-color="#3d0606" stop-opacity="0.78"/>
      <stop offset="1" stop-color="#1a0202" stop-opacity="0.95"/>
    </radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff7d1"/>
      <stop offset="0.45" stop-color="#ffd166"/>
      <stop offset="0.75" stop-color="#e09b25"/>
      <stop offset="1" stop-color="#ffe9a3"/>
    </linearGradient>
    <linearGradient id="goldH" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff2b8"/>
      <stop offset="0.5" stop-color="#e3a42e"/>
      <stop offset="1" stop-color="#ffe08a"/>
    </linearGradient>
    <filter id="shadow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="blur"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>`;
  const svgOpen = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}`;

  // Lớp dưới: phủ màu + khung + vòng vàng; lớp trên: chữ (vẽ sau cành đào để không bị che)
  const backSvg = `${svgOpen}
  <rect width="${W}" height="${H}" fill="url(#vig)"/>
  <rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="#f5c96b" stroke-opacity="0.9" stroke-width="3"/>
  <rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="#f5c96b" stroke-opacity="0.35" stroke-width="1.5"/>
  ${ring}
</svg>`;
  const frontSvg = `${svgOpen}
  ${shadowed.map((p) => `<path d="${p.d}" fill="#000" fill-opacity="0.6" transform="translate(0 3)" filter="url(#shadow)"/>`).join("\n  ")}
  ${shadowed.map((p) => `<path d="${p.d}" fill="${p.fill}"/>`).join("\n  ")}
  ${parts.join("\n  ")}
</svg>`;

  const layers = [{ input: Buffer.from(backSvg), top: 0, left: 0 }];
  layers.push({ input: a.branch, top: -8, left: -10 });
  layers.push({ input: a.branchFlip, top: -8, left: W - BRANCH_W + 10 });

  if (hasAvatar) {
    const d = 256;
    const mask = Buffer.from(`<svg width="${d}" height="${d}"><circle cx="${d / 2}" cy="${d / 2}" r="${d / 2}" fill="#fff"/></svg>`);
    try {
      const round = await sharp(opts.avatar)
        .resize(d, d, { fit: "cover" })
        .composite([{ input: mask, blend: "dest-in" }])
        .png()
        .toBuffer();
      layers.push({ input: round, top: 330 - d / 2, left: leftCx - d / 2 });
    } catch {
      // ảnh hỏng → bỏ qua, vẫn trả ảnh preview không có avatar
    }
  } else {
    layers.push({ input: a.lion, top: Math.round(330 - a.lionH / 2 + 20), left: Math.round(leftCx - a.lionW / 2) });
  }
  layers.push({ input: Buffer.from(frontSvg), top: 0, left: 0 });

  return sharp(a.bg).composite(layers).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
}

module.exports = { renderOgImage, upcomingTetYear, canChiOf, escapeXml, SALUTE };
