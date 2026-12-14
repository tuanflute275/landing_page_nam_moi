/**
 * shake.js — Lắc điện thoại để hái lộc: hoa mai đào rụng xuống, một quẻ lộc rơi ra giữa
 * màn hình, kèm rung và tiếng xu. iPhone cần xin quyền cảm biến trong lần bấm "Mở Thiệp".
 */
(function () {
  "use strict";

  var DME = window.DeviceMotionEvent;
  if (!DME) return;
  var isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  if (!isTouch) return;

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var LOC = [
    "Tiền vào như nước, tiền ra nhỏ giọt 💰",
    "Sức khoẻ dồi dào, ăn Tết thật no 🍖",
    "Công việc thăng tiến, sếp thương đồng nghiệp quý 📈",
    "Tình duyên nở rộ như hoa mai đầu xuân 💕",
    "Học đâu nhớ đó, thi đâu đỗ đó 📚",
    "Gia đình êm ấm, cười nhiều hơn giận 🏡",
    "Đi đâu cũng gặp quý nhân phù trợ 🍀",
    "Lì xì năm nay dày cộm 🧧",
    "Bình an cả năm, vạn sự hanh thông ✨",
    "Ngủ đủ giấc, ăn đúng bữa, đời nhẹ tênh 😴",
    "Nhà cửa ấm êm, phúc khí đầy nhà 🌸",
    "Ước gì được nấy, mơ gì có nấy 🌟",
  ];

  var COOLDOWN = 4000;
  var lastFire = 0;
  var spikes = [];
  var prev = null;
  var listening = false;

  function blocked() {
    var splash = document.getElementById("splash-screen");
    if (splash && !splash.classList.contains("splash-hide")) return true;
    // Đang mở panel / hộp thoại thì không hái lộc
    return !!document.querySelector(
      "#share-overlay:not(.hidden), #playlist-overlay:not(.hidden), #lantern-overlay:not(.hidden), " +
        "#wishwall-overlay:not(.hidden), #secret-overlay:not(.hidden), #xin-xam-overlay:not(.hidden), " +
        "#minigame-overlay:not(.hidden), #banhchung-overlay:not(.hidden), #np-panel:not(.hidden), #loc-card"
    );
  }

  // Lắc = 2 cú giật mạnh trong vòng 700ms
  function onMotion(e) {
    var a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    if (prev) {
      var delta = Math.abs(a.x - prev.x) + Math.abs(a.y - prev.y) + Math.abs(a.z - prev.z);
      var now = Date.now();
      if (delta > 30) {
        spikes.push(now);
        spikes = spikes.filter(function (t) {
          return now - t < 700;
        });
        if (spikes.length >= 2 && now - lastFire > COOLDOWN && !blocked()) {
          lastFire = now;
          spikes = [];
          pickLoc();
        }
      }
    }
    prev = { x: a.x, y: a.y, z: a.z };
  }

  function listen() {
    if (listening) return;
    listening = true;
    window.addEventListener("devicemotion", onMotion);
  }

  function petalRain() {
    if (reduceMotion || window.isLiteMode) return;
    var box = document.createElement("div");
    box.className = "shake-rain";
    document.body.appendChild(box);
    var items = ["🌸", "🌼", "🌸", "🌼", "🪙"];
    for (var i = 0; i < 26; i++) {
      var p = document.createElement("span");
      p.className = "loc-piece";
      p.textContent = items[i % items.length];
      p.style.left = Math.random() * 100 + "%";
      p.style.fontSize = 16 + Math.random() * 16 + "px";
      p.style.animationDuration = 2.4 + Math.random() * 1.8 + "s";
      p.style.animationDelay = Math.random() * 0.6 + "s";
      p.style.setProperty("--dx", Math.random() * 100 - 50 + "px");
      p.style.setProperty("--rot", Math.random() * 720 - 360 + "deg");
      box.appendChild(p);
    }
    setTimeout(function () {
      box.remove();
    }, 5000);
  }

  function pickLoc() {
    if (window.haptic) window.haptic([60, 40, 90]);
    if (window.trackEvent) window.trackEvent("shake_loc");
    if (window.SFX) window.SFX.play("coin");
    petalRain();

    var card = document.createElement("div");
    card.id = "loc-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Quẻ lộc đầu năm");
    var title = document.createElement("div");
    title.className = "loc-card-title";
    title.textContent = "🧧 Quẻ lộc đầu năm";
    var text = document.createElement("div");
    text.className = "loc-card-text";
    text.textContent = LOC[Math.floor(Math.random() * LOC.length)];
    var hint = document.createElement("div");
    hint.className = "loc-card-hint";
    hint.textContent = "Chạm để đóng · lắc tiếp để hái thêm";
    card.appendChild(title);
    card.appendChild(text);
    card.appendChild(hint);
    document.body.appendChild(card);

    var timer = setTimeout(close, 6000);
    function close() {
      clearTimeout(timer);
      card.classList.add("loc-card-out");
      setTimeout(function () {
        card.remove();
      }, 400);
    }
    card.addEventListener("click", close);
  }

  function hintOnce() {
    try {
      if (sessionStorage.getItem("shake-hint")) return;
      sessionStorage.setItem("shake-hint", "1");
    } catch (e) {}
    setTimeout(function () {
      if (window.showToast) window.showToast("Lắc điện thoại để hái lộc đầu năm 🌸", 4000);
    }, 11000);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("splash-open-btn");
    var splash = document.getElementById("splash-screen");
    if (typeof DME.requestPermission === "function") {
      // iPhone: chỉ được xin quyền ngay trong một lần chạm
      if (btn) {
        btn.addEventListener("click", function () {
          DME.requestPermission()
            .then(function (state) {
              if (state === "granted") {
                listen();
                hintOnce();
              }
            })
            .catch(function () {});
        });
      }
    } else {
      listen();
      if (!splash || splash.classList.contains("splash-hide")) hintOnce();
      else if (btn) btn.addEventListener("click", hintOnce);
    }
  });
})();
