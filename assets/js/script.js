"use strict";
/**
 * Hiện lời chúc như nét mực thư pháp: từng chữ loang ra từ mờ sang rõ,
 * giữ một lúc rồi tan lên trên và chuyển sang lời chúc khác.
 * Tên người nhận (link có ?to=) được tô vàng ánh kim.
 */
function shuffle(t) {
  let r = t.length;
  for (; r > 0; ) {
    let e = Math.floor(Math.random() * r);
    r--, ([t[r], t[e]] = [t[e], t[r]]);
  }
  return t;
}

const typeWriterElement = document.getElementById("typewriter");
const textArray = shuffle(arrayList.slice());
const INK_STEP = 75;
const INK_HOLD = 7000;

function graphemes(str) {
  if (window.Intl && Intl.Segmenter) {
    return Array.from(new Intl.Segmenter("vi", { granularity: "grapheme" }).segment(str), (s) => s.segment);
  }
  return Array.from(str);
}

// Trả về các đoạn [text, laTen] để tô riêng tên người nhận
function splitByName(text, name) {
  if (!name) return [[text, false]];
  const i = text.indexOf(name);
  if (i === -1) return [[text, false]];
  return [
    [text.slice(0, i), false],
    [name, true],
    [text.slice(i + name.length), false],
  ];
}

// Dựng sẵn toàn bộ chữ ở trạng thái ẩn (giữ chỗ để bố cục không nhảy), trả về danh sách chữ
function buildInk(text) {
  typeWriterElement.textContent = "";
  const chars = [];
  splitByName(text, window.__greetName).forEach(function (part) {
    const isName = part[1];
    part[0].split(/(\s+)/).forEach(function (token) {
      if (!token) return;
      if (/^\s+$/.test(token)) {
        typeWriterElement.appendChild(document.createTextNode(token));
        return;
      }
      const word = document.createElement("span");
      word.className = isName ? "ink-word ink-name" : "ink-word";
      graphemes(token).forEach(function (ch) {
        const c = document.createElement("span");
        c.className = "ink-pending";
        c.textContent = ch;
        word.appendChild(c);
        chars.push(c);
      });
      typeWriterElement.appendChild(word);
    });
  });
  return chars;
}

const caret = document.createElement("span");
caret.className = "ink-caret";

// Viết từng chữ một, mỗi chữ loang mực vàng; con trỏ phát sáng chạy theo
function writeInk(chars, done) {
  let i = 0;
  (function step() {
    if (i >= chars.length) return done();
    const c = chars[i++];
    c.className = "ink";
    c.after(caret);
    const ch = c.textContent;
    const pause = /[.,!?]/.test(ch) ? 380 : INK_STEP + Math.random() * INK_STEP;
    setTimeout(step, pause);
  })();
}

// Xoá ngược từ cuối, nhanh hơn lúc viết
function eraseInk(chars, done) {
  let i = chars.length - 1;
  (function step() {
    if (i < 0) return done();
    const c = chars[i--];
    c.classList.add("ink-gone");
    c.before(caret);
    setTimeout(step, 18);
  })();
}

function showGreeting(i) {
  const chars = buildInk(textArray[i % textArray.length]);
  writeInk(chars, function () {
    if (textArray.length === 1) return;
    setTimeout(function () {
      eraseInk(chars, function () {
        setTimeout(function () {
          showGreeting(i + 1);
        }, 500 + TIME_WRITER);
      });
    }, INK_HOLD);
  });
}

// Chờ màn "Mở Thiệp" đóng hẳn mới bắt đầu viết, để người nhận thấy từ chữ đầu tiên
function startWhenOpened() {
  const splash = document.getElementById("splash-screen");
  const begin = function () {
    setTimeout(function () {
      showGreeting(0);
    }, TIME_WRITER + 600);
  };
  if (!splash || splash.classList.contains("splash-hide")) return begin();
  const obs = new MutationObserver(function () {
    if (!splash.classList.contains("splash-hide")) return;
    obs.disconnect();
    begin();
  });
  obs.observe(splash, { attributes: true, attributeFilter: ["class"] });
}

if (typeWriterElement) startWhenOpened();
