/**
 * splash-fx.js — Hiệu ứng cho màn "Mở Thiệp": pháo hoa canvas phía sau khung thiệp,
 * chạm vào nền để bắn thêm, khung thiệp nghiêng 3D theo chuột (desktop).
 * Tự dừng khi màn splash đã đóng để không tốn pin.
 */
(function () {
  "use strict";

  var splash = document.getElementById("splash-screen");
  var canvas = document.getElementById("splash-fx");
  if (!splash || !canvas || !canvas.getContext) return;

  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;

  var ctx = canvas.getContext("2d");
  var small = window.innerWidth <= 480;
  var HUES = [45, 40, 12, 350, 50, 28];
  var W = 0;
  var H = 0;
  var sparks = [];
  var rockets = [];
  var running = false;
  var raf = 0;
  var nextLaunch = 0;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = splash.clientWidth;
    H = splash.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burst(x, y, count, hue) {
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = Math.random() * 4.2 + 0.8;
      sparks.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.01 + Math.random() * 0.012,
        hue: hue + Math.random() * 24 - 12,
        size: 1 + Math.random() * 1.8,
      });
    }
    if (sparks.length > 900) sparks.splice(0, sparks.length - 900);
  }

  function launch() {
    rockets.push({
      x: W * (0.12 + Math.random() * 0.76),
      y: H,
      ty: H * (0.08 + Math.random() * 0.32),
      vy: -(H * 0.011 + 4),
      hue: HUES[Math.floor(Math.random() * HUES.length)],
    });
  }

  function frame(t) {
    if (!running) return;
    raf = requestAnimationFrame(frame);

    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    if (t > nextLaunch) {
      launch();
      nextLaunch = t + 700 + Math.random() * 900;
    }

    for (var i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i];
      r.y += r.vy;
      ctx.fillStyle = "hsla(" + r.hue + ",100%,80%,0.9)";
      ctx.fillRect(r.x - 1, r.y, 2, 8);
      if (r.y <= r.ty) {
        burst(r.x, r.y, small ? 34 : 60, r.hue);
        rockets.splice(i, 1);
      }
    }

    for (var j = sparks.length - 1; j >= 0; j--) {
      var s = sparks[j];
      s.vx *= 0.985;
      s.vy = s.vy * 0.985 + 0.045;
      s.x += s.vx;
      s.y += s.vy;
      s.life -= s.decay;
      if (s.life <= 0) {
        sparks.splice(j, 1);
        continue;
      }
      ctx.fillStyle = "hsla(" + s.hue + ",100%," + (55 + s.life * 20) + "%," + s.life + ")";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.5 + s.life * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function start() {
    if (running) return;
    running = true;
    nextLaunch = 0;
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  window.splashBurst = function (x, y) {
    if (!running) return;
    burst(x, y, small ? 50 : 90, 45);
    burst(x, y, 36, 12);
  };

  resize();
  window.addEventListener("resize", resize);
  start();
  setTimeout(function () {
    if (running) launch();
  }, 400);

  // Đóng splash → dừng vẽ sau khi hiệu ứng mờ dần xong
  new MutationObserver(function () {
    if (splash.classList.contains("splash-hide")) setTimeout(stop, 1000);
  }).observe(splash, { attributes: true, attributeFilter: ["class"] });

  document.addEventListener("visibilitychange", function () {
    if (splash.classList.contains("splash-hide")) return;
    if (document.hidden) stop();
    else start();
  });

  // Chạm vào nền (không phải nút) → bắn pháo tại chỗ chạm
  splash.addEventListener("click", function (e) {
    if (e.target.closest("button")) return;
    window.splashBurst(e.clientX, e.clientY);
  });

  // Khung thiệp nghiêng nhẹ theo chuột (chỉ máy có chuột thật)
  var wrap = splash.querySelector(".splash-wrap");
  if (wrap && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    splash.addEventListener("pointermove", function (e) {
      var px = e.clientX / window.innerWidth - 0.5;
      var py = e.clientY / window.innerHeight - 0.5;
      wrap.style.transform =
        "perspective(1000px) rotateY(" + px * 8 + "deg) rotateX(" + -py * 6 + "deg)";
    });
    splash.addEventListener("pointerleave", function () {
      wrap.style.transform = "";
    });
  }
})();
