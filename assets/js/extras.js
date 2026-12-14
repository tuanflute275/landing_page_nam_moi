/**
 * extras.js — Các chi tiết tăng trải nghiệm trên trang chính:
 * vệt kim tuyến theo chuột/ngón tay, nhạc to dần khi mở thiệp, thanh sóng nhạc thật,
 * trống lân + pháo lúc giao thừa, nút "Chúc lại", "Bạn là người thứ X mở thiệp",
 * thả đèn trời ước nguyện.
 */
(function () {
  "use strict";

  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var params = new URLSearchParams(location.search);

  function onSplashClosed(cb) {
    var splash = document.getElementById("splash-screen");
    if (!splash || splash.classList.contains("splash-hide")) return cb();
    var obs = new MutationObserver(function () {
      if (!splash.classList.contains("splash-hide")) return;
      obs.disconnect();
      cb();
    });
    obs.observe(splash, { attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- 1. Vệt kim tuyến theo chuột / ngón tay ---------- */
  function sparkleTrail() {
    if (reduceMotion) return;
    var canvas = document.createElement("canvas");
    canvas.id = "sparkle-trail";
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var dots = [];
    var running = false;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    function frame() {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (var i = dots.length - 1; i >= 0; i--) {
        var d = dots[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vy += 0.04;
        d.life -= 0.03;
        if (d.life <= 0) {
          dots.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = d.life;
        ctx.fillStyle = "hsl(" + d.hue + ",100%,70%)";
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * d.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (dots.length) requestAnimationFrame(frame);
      else running = false;
    }

    window.addEventListener("pointermove", function (e) {
      if (window.isLiteMode) return;
      for (var i = 0; i < 2; i++) {
        dots.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.random() * 1.6 - 0.8,
          vy: Math.random() * -1.2,
          r: 1.5 + Math.random() * 2.5,
          life: 1,
          hue: 38 + Math.random() * 20,
        });
      }
      if (dots.length > 160) dots.splice(0, dots.length - 160);
      if (!running) {
        running = true;
        requestAnimationFrame(frame);
      }
    });
  }

  /* ---------- 2 & 3. Nhạc to dần + thanh sóng nhạc thật ---------- */
  var analyser = null;
  var audioCtx = null;

  function setupAudio() {
    var audioEl = document.getElementById("audioEl");
    var btn = document.getElementById("splash-open-btn");
    if (!audioEl || !btn) return;

    btn.addEventListener("click", function () {
      // Nhạc to dần trong 3 giây thay vì phát to ngay. Dùng performance.now() và kẹp trong [0, 1]:
      // mốc thời gian của requestAnimationFrame có thể sớm hơn `start`, ra số âm làm volume báo lỗi.
      // Người dùng tự chỉnh âm lượng trong lúc đó thì dừng tăng.
      audioEl.volume = 0;
      var start = performance.now();
      var lastSet = 0;
      (function ramp() {
        if (Math.abs(audioEl.volume - lastSet) > 0.01 || audioEl.muted) return;
        var k = Math.max(0, Math.min(1, (performance.now() - start) / 3000));
        audioEl.volume = lastSet = k;
        if (k < 1) requestAnimationFrame(ramp);
      })();

      // Nối nhạc vào bộ phân tích tần số; phải tạo ngay trong lần chạm để không bị trình duyệt chặn
      if (analyser) return;
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctor();
        var src = audioCtx.createMediaElementSource(audioEl);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        analyser.connect(audioCtx.destination);
        audioEl.addEventListener("play", function () {
          if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
        });
        document.addEventListener("visibilitychange", function () {
          if (!document.hidden && audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
        });
        drawViz();
      } catch (e) {
        analyser = null;
      }
    });
  }

  function drawViz() {
    var data = new Uint8Array(analyser.frequencyBinCount);
    var pill = document.getElementById("np-pill");
    var bars = pill ? pill.querySelectorAll(".np-pill-eq span") : [];
    var panelCanvas = null;

    function ensurePanelCanvas() {
      if (panelCanvas) return panelCanvas;
      var art = document.querySelector(".np-panel-art");
      if (!art) return null;
      panelCanvas = document.createElement("canvas");
      panelCanvas.className = "np-viz";
      panelCanvas.width = 240;
      panelCanvas.height = 56;
      art.parentNode.insertBefore(panelCanvas, art);
      art.style.display = "none";
      return panelCanvas;
    }

    if (pill) pill.classList.add("np-live");

    (function loop() {
      requestAnimationFrame(loop);
      if (document.hidden) return;
      analyser.getByteFrequencyData(data);
      for (var i = 0; i < bars.length; i++) {
        var v = data[2 + i * 4] / 255;
        bars[i].style.height = 3 + v * 11 + "px";
      }
      var panel = document.getElementById("np-panel");
      if (!panel || panel.classList.contains("hidden")) return;
      var c = ensurePanelCanvas();
      if (!c) return;
      var g = c.getContext("2d");
      g.clearRect(0, 0, c.width, c.height);
      var n = 24;
      var w = c.width / n;
      for (var j = 0; j < n; j++) {
        var h = Math.max(3, (data[j] / 255) * c.height);
        var grad = g.createLinearGradient(0, c.height - h, 0, c.height);
        grad.addColorStop(0, "#ffd76a");
        grad.addColorStop(1, "#d4762a");
        g.fillStyle = grad;
        g.fillRect(j * w + 2, c.height - h, w - 4, h);
      }
    })();
  }

  /* ---------- 4. Trống lân + pháo nổ lúc giao thừa ---------- */
  document.addEventListener("newyear:arrived", function () {
    if (!window.SFX) return;
    [0, 700, 1400].forEach(function (d) {
      setTimeout(function () {
        window.SFX.play("lion");
      }, d);
    });
    var at = 2000;
    for (var i = 0; i < 18; i++) {
      at += 60 + Math.random() * 110;
      setTimeout(function () {
        window.SFX.play("cracker");
      }, at);
    }
  });

  /* ---------- 5. Nút "Chúc lại" người gửi ---------- */
  function replyButton() {
    var from = (params.get("from") || "").trim().slice(0, 40);
    var to = (params.get("to") || "").trim().slice(0, 40);
    if (!from) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "reply-btn reply-pending";
    btn.textContent = "💌 Chúc lại " + from;
    btn.addEventListener("click", function () {
      if (window.openSharePanel) window.openSharePanel({ to: from, from: to });
    });
    // Điện thoại: nằm ngay dưới lời chúc. Laptop: đầu cột nút bên phải, không che hình giữa trang.
    var mobile = window.matchMedia("(max-width: 480px)");
    function place() {
      var box = document.querySelector(".centeredBox");
      if (mobile.matches && box) box.appendChild(btn);
      else document.body.appendChild(btn);
      btn.classList.toggle("reply-inline", mobile.matches && !!box);
    }
    place();
    if (mobile.addEventListener) mobile.addEventListener("change", place);
    onSplashClosed(function () {
      setTimeout(function () {
        btn.classList.remove("reply-pending");
      }, 1500);
    });
  }

  /* ---------- 6. "Bạn là người thứ X mở thiệp" ---------- */
  function openerCount() {
    fetch("/api/count")
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (json) {
        if (!json || !json.visits || !window.showToast) return;
        var n = Number(json.visits).toLocaleString("vi-VN");
        setTimeout(function () {
          window.showToast("Bạn là người thứ " + n + " mở thiệp 🎉", 4000);
        }, 6500);
      })
      .catch(function () {});
  }

  /* ---------- 7. Thả đèn trời ước nguyện ---------- */
  function skyLantern() {
    var openBtn = document.getElementById("open-sky-lantern");
    var overlay = document.getElementById("lantern-overlay");
    if (!openBtn || !overlay) return;
    var input = document.getElementById("lantern-input");
    var sendBtn = document.getElementById("lantern-send");
    var closeBtn = document.getElementById("lantern-close");

    function close() {
      overlay.classList.add("hidden");
    }

    openBtn.addEventListener("click", function () {
      var menu = document.getElementById("setting-menu");
      if (menu) menu.classList.remove("active");
      overlay.classList.remove("hidden");
      input.value = "";
      setTimeout(function () {
        input.focus();
      }, 150);
    });
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });

    sendBtn.addEventListener("click", function () {
      var wish = input.value.trim().slice(0, 80);
      if (!wish) {
        input.focus();
        return;
      }
      close();
      release(wish);
    });

    function release(wish) {
      var el = document.createElement("div");
      el.className = "sky-lantern";
      el.style.left = 35 + Math.random() * 30 + "%";
      var body = document.createElement("div");
      body.className = "sky-lantern-body";
      var text = document.createElement("div");
      text.className = "sky-lantern-text";
      text.textContent = wish;
      el.appendChild(body);
      el.appendChild(text);
      document.body.appendChild(el);
      if (window.SFX) window.SFX.play("success");
      if (window.haptic) window.haptic(30);
      el.addEventListener("animationend", function (ev) {
        if (ev.target === el) el.remove();
      });
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    sparkleTrail();
    setupAudio();
    replyButton();
    skyLantern();
    onSplashClosed(openerCount);
  });
})();
