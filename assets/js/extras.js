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

  /* ---------- Cụm nút cho người nhận: lì xì bí mật + Chúc lại, luôn đi liền nhau ----------
     Màn rộng tới 1100px: nằm ngay dưới lời chúc. Màn lớn hơn: góc dưới phải, sát cột nút tròn. */
  var ctaStack = null;
  function getCtaStack() {
    if (ctaStack) return ctaStack;
    ctaStack = document.createElement("div");
    ctaStack.id = "cta-stack";
    var narrow = window.matchMedia("(max-width: 1100px)");
    function place() {
      var box = document.querySelector(".centeredBox");
      var inline = narrow.matches && !!box;
      if (inline) box.appendChild(ctaStack);
      else document.body.appendChild(ctaStack);
      ctaStack.classList.toggle("cta-inline", inline);
    }
    place();
    if (narrow.addEventListener) narrow.addEventListener("change", place);
    return ctaStack;
  }

  /* ---------- 5. Nút "Chúc lại" người gửi ---------- */
  function replyButton() {
    var from = (params.get("from") || "").trim().slice(0, 40);
    var to = (params.get("to") || "").trim().slice(0, 40);
    if (!from) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "reply-btn";
    btn.className = "reply-btn reply-pending";
    document.body.classList.add("has-reply");
    btn.textContent = "💌 Chúc lại " + from;
    btn.addEventListener("click", function () {
      if (window.openSharePanel) window.openSharePanel({ to: from, from: to });
    });
    getCtaStack().appendChild(btn);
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

  /* ---------- 8. Bấm đèn lồng: lắc mạnh + bung kim tuyến ---------- */
  function glitterBurst(x, y) {
    if (reduceMotion) return;
    var colors = ["#ffd76a", "#fff4c2", "#ff9f43", "#ff6b6b"];
    for (var i = 0; i < 22; i++) {
      var g = document.createElement("span");
      g.className = "glitter";
      var a = Math.random() * Math.PI * 2;
      var d = 40 + Math.random() * 90;
      g.style.left = x + "px";
      g.style.top = y + "px";
      g.style.background = colors[i % colors.length];
      g.style.setProperty("--gx", Math.cos(a) * d + "px");
      g.style.setProperty("--gy", Math.sin(a) * d * 0.6 + 60 + Math.random() * 80 + "px");
      g.addEventListener("animationend", function () {
        this.remove();
      });
      document.body.appendChild(g);
    }
  }

  function lanternTap() {
    document.querySelectorAll(".den-long__group img").forEach(function (img) {
      img.addEventListener("click", function (e) {
        img.classList.remove("lantern-hit");
        void img.offsetWidth;
        img.classList.add("lantern-hit");
        glitterBurst(e.clientX, e.clientY);
        if (window.SFX) window.SFX.play("coin");
        if (window.haptic) window.haptic(25);
      });
    });
  }

  /* ---------- 9. Bao lì xì có lời nhắn bí mật (?msg=) ---------- */
  function secretLixi() {
    var msg = (params.get("msg") || "").trim().slice(0, 150);
    if (!msg) return;
    var from = (params.get("from") || "").trim().slice(0, 40);

    var chip = document.createElement("button");
    chip.type = "button";
    chip.id = "secret-lixi-btn";
    chip.className = "secret-chip secret-pending";
    chip.textContent = "🧧 Bạn có một bao lì xì";

    // Đứng ngay trên nút "Chúc lại" trong cùng một cụm
    var stack = getCtaStack();
    stack.insertBefore(chip, stack.firstChild);
    onSplashClosed(function () {
      setTimeout(function () {
        chip.classList.remove("secret-pending");
      }, 2600);
    });

    var overlay = document.createElement("div");
    overlay.id = "secret-overlay";
    overlay.className = "hidden";
    overlay.innerHTML =
      '<div class="secret-card">' +
      '<button type="button" class="wish-close secret-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>' +
      '<div class="secret-env">' +
      '<div class="secret-letter"><p class="secret-msg"></p><p class="secret-from"></p></div>' +
      '<div class="secret-body"><span class="secret-seal">Lộc</span></div>' +
      '<div class="secret-flap"></div>' +
      "</div>" +
      '<button type="button" id="secret-open-btn" class="wish-submit">Mở bao lì xì</button>' +
      "</div>";
    document.body.appendChild(overlay);
    overlay.querySelector(".secret-msg").textContent = msg;
    overlay.querySelector(".secret-from").textContent = from ? "— " + from : "";
    var env = overlay.querySelector(".secret-env");
    var openBtn = overlay.querySelector("#secret-open-btn");

    function open() {
      if (env.classList.contains("opened")) return;
      env.classList.add("opened");
      openBtn.textContent = "Đóng";
      if (window.SFX) window.SFX.play("coin");
      if (window.haptic) window.haptic([30, 40, 30]);
      var r = env.getBoundingClientRect();
      glitterBurst(r.left + r.width / 2, r.top + 20);
    }
    function close() {
      overlay.classList.add("hidden");
    }

    chip.addEventListener("click", function () {
      env.classList.remove("opened");
      openBtn.textContent = "Mở bao lì xì";
      overlay.classList.remove("hidden");
    });
    env.addEventListener("click", open);
    openBtn.addEventListener("click", function () {
      if (env.classList.contains("opened")) close();
      else open();
    });
    overlay.querySelector(".secret-close").addEventListener("click", close);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });
  }

  /* ---------- 10. Máy quay lia vào cảnh chính khi cổng mở ---------- */
  function cameraIntro() {
    if (reduceMotion) return;
    var splash = document.getElementById("splash-screen");
    var holder = document.querySelector(".holder");
    if (!splash || !holder || splash.classList.contains("splash-hide")) return;
    var obs = new MutationObserver(function () {
      if (!splash.classList.contains("splash-opening")) return;
      obs.disconnect();
      holder.classList.add("cam-intro");
      setTimeout(function () {
        holder.classList.remove("cam-intro");
      }, 4500);
    });
    obs.observe(splash, { attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- 11. Nút nổi "Xem bắn pháo hoa": tự hiện nhãn một lần sau khi mở thiệp ---------- */
  function fireworkHint() {
    var wrap = document.getElementById("firework-wrapper");
    if (!wrap) return;
    try {
      if (sessionStorage.getItem("firework-hint")) return;
    } catch (e) {}
    onSplashClosed(function () {
      setTimeout(function () {
        wrap.classList.add("hint");
        try {
          sessionStorage.setItem("firework-hint", "1");
        } catch (e) {}
        setTimeout(function () {
          wrap.classList.remove("hint");
        }, 4500);
      }, 2500);
    });
  }

  /* ---------- 12. Bấm nút pháo hoa: nút bung sáng + bắn vài quả ngay trên trang rồi mở tab pháo hoa ---------- */
  function fireworkFabBurst() {
    var fab = document.getElementById("firework-fab");
    if (!fab) return;
    fab.addEventListener("click", function () {
      // Không chặn link: tab pháo hoa vẫn mở ngay, hiệu ứng chạy ở trang chủ phía sau
      fab.classList.remove("fab-pop");
      void fab.offsetWidth;
      fab.classList.add("fab-pop");
      if (window.SFX) window.SFX.play("cracker");
      if (window.isLiteMode || typeof launchShellFromConfig !== "function") return;
      if (!reduceMotion) {
        var flash = document.createElement("div");
        flash.id = "firework-flash";
        document.body.appendChild(flash);
        setTimeout(function () {
          flash.remove();
        }, 1000);
      }
      // Loạt 7 quả rải khắp trời, nổ dồn dập như màn kết
      var w = window.innerWidth;
      var h = window.innerHeight;
      var spots = [0.5, 0.25, 0.75, 0.38, 0.62, 0.15, 0.85];
      spots.forEach(function (fx, i) {
        setTimeout(function () {
          try {
            launchShellFromConfig({ x: w * fx, y: h * (0.18 + Math.random() * 0.17) });
          } catch (e) {}
          if (window.SFX && i % 2) window.SFX.play("cracker");
        }, i * 180);
      });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    fireworkHint();
    fireworkFabBurst();
    cameraIntro();
    sparkleTrail();
    setupAudio();
    replyButton();
    secretLixi();
    lanternTap();
    skyLantern();
    onSplashClosed(openerCount);
  });
})();
