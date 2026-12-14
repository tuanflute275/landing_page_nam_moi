/**
 * wow.js — Hiệu ứng "wow": chạm để bắn pháo hoa, đếm ngược 10 giây cuối
 * trước giao thừa (kèm pháo hoa nổ từng nhịp) và mưa lộc khi năm mới đến.
 * Xem thử: mở trang với ?demo=giaothua
 */
(function () {
  "use strict";

  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function isLite() {
    return !!window.isLiteMode;
  }

  function sfx(name) {
    if (window.SFX) window.SFX.play(name);
  }

  function shoot(pos) {
    if (isLite() || typeof launchShellFromConfig !== "function") return;
    launchShellFromConfig(pos);
  }

  // ---- 1. Chạm vào màn hình để bắn pháo hoa ----
  var lastShot = 0;

  function splashIsOpen() {
    var s = document.getElementById("splash-screen");
    return !!s && !s.classList.contains("splash-hide");
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    // Chỉ nhận chạm vào nền trống; nút, panel, overlay đều có phần tử riêng nên không bị tính.
    if (t !== document.body && t !== document.documentElement && t.id !== "canvasSnow") return;
    if (splashIsOpen()) return;
    var now = Date.now();
    if (now - lastShot < 150) return;
    lastShot = now;
    shoot({ x: ev.clientX, y: ev.clientY });
    if (window.haptic) window.haptic(15);
  });

  function hintTapToShoot() {
    var splash = document.getElementById("splash-screen");
    if (!splash || !window.showToast || sessionStorage.getItem("tap-hint")) return;
    var obs = new MutationObserver(function () {
      if (!splash.classList.contains("splash-hide")) return;
      obs.disconnect();
      sessionStorage.setItem("tap-hint", "1");
      setTimeout(function () {
        window.showToast("Chạm vào màn hình để bắn pháo hoa 🎆", 3500);
      }, 2500);
    });
    obs.observe(splash, { attributes: true, attributeFilter: ["class"] });
  }

  // ---- 2. Đếm ngược 10 giây cuối ----
  var overlay = null;
  var numEl = null;
  var lastSec = -1;

  function buildOverlay() {
    overlay = document.createElement("div");
    overlay.id = "gt-countdown";
    overlay.innerHTML =
      '<div class="gt-label">Giao thừa sắp điểm</div>' +
      '<div class="gt-num" id="gt-num"></div>' +
      '<div class="gt-sub">✨ Năm mới đang đến ✨</div>';
    document.body.appendChild(overlay);
    numEl = overlay.querySelector("#gt-num");
  }

  function tick(sec) {
    if (!overlay) buildOverlay();
    overlay.classList.add("gt-show");
    numEl.textContent = sec;
    numEl.style.animation = "none";
    void numEl.offsetWidth;
    numEl.style.animation = "";
    sfx("pop");
    if (window.haptic) window.haptic(sec <= 3 ? 60 : 20);
    // Pháo hoa nổ dồn dập dần về 0: 3 phát cuối nổ liên tiếp
    shoot();
    if (sec <= 3) setTimeout(shoot, 250);
    if (sec <= 3) setTimeout(shoot, 500);
  }

  function hideOverlay() {
    if (overlay) overlay.classList.remove("gt-show");
  }

  function watchCountdown() {
    setInterval(function () {
      if (window.__newYearArrived || !window.__tetTarget) return hideOverlay();
      var diff = window.__tetTarget - Date.now();
      if (diff <= 0) return hideOverlay();
      if (diff > 10000) return;
      var sec = Math.ceil(diff / 1000);
      if (sec === lastSec) return;
      lastSec = sec;
      tick(sec);
    }, 100);
  }

  // ---- 3. Mưa lộc khi năm mới đến ----
  var RAIN_ITEMS = ["🧧", "🌸", "✨", "💰", "🌼", "🪙"];

  function rainLoc() {
    if (reduceMotion || isLite()) return;
    var box = document.createElement("div");
    box.id = "loc-rain";
    document.body.appendChild(box);
    var count = 0;
    var timer = setInterval(function () {
      var p = document.createElement("span");
      p.className = "loc-piece";
      p.textContent = RAIN_ITEMS[Math.floor(Math.random() * RAIN_ITEMS.length)];
      p.style.left = Math.random() * 100 + "%";
      p.style.fontSize = 18 + Math.random() * 18 + "px";
      p.style.animationDuration = 4 + Math.random() * 3 + "s";
      p.style.setProperty("--dx", Math.random() * 120 - 60 + "px");
      p.style.setProperty("--rot", Math.random() * 720 - 360 + "deg");
      p.addEventListener("animationend", function () {
        p.remove();
      });
      box.appendChild(p);
      if (++count > 110) {
        clearInterval(timer);
        setTimeout(function () {
          box.remove();
        }, 8000);
      }
    }, 110);
  }

  document.addEventListener("newyear:arrived", function () {
    hideOverlay();
    sfx("success");
    rainLoc();
  });

  document.addEventListener("DOMContentLoaded", function () {
    hintTapToShoot();
    watchCountdown();
  });
})();
