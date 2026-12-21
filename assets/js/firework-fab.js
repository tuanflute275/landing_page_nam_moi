/**
 * firework-fab.js — Pháo hoa mini quanh nút "Xem bắn pháo hoa" (#firework-fab):
 * cứ vài giây một quả pháo nhỏ bay lên từ nút rồi nổ bung nhiều màu, để người xem chú ý
 * và hiểu ngay nút này làm gì. Rê chuột vào nút thì bắn ngay một quả.
 * Tắt ở chế độ nhẹ, khi máy bật giảm chuyển động, và tạm dừng khi tab bị ẩn.
 */
(function () {
  "use strict";

  var PALETTES = [
    ["#ffd76a", "#fff3c4", "#ff9f43"],
    ["#ff5f6d", "#ffc3a0", "#ffd76a"],
    ["#b36bff", "#f3a6ff", "#ffffff"],
    ["#5ad1ff", "#c6f4ff", "#ffd76a"],
    ["#7dff9b", "#fff3c4", "#5ad1ff"],
  ];

  function start() {
    var fab = document.getElementById("firework-fab");
    if (!fab) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    var canvas = document.createElement("canvas");
    canvas.id = "firework-fab-sky";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var dpr = 1;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    var rockets = [];
    var sparks = [];
    var running = false;

    function lite() {
      return !!window.isLiteMode;
    }

    function splashOpen() {
      var s = document.getElementById("splash-screen");
      return !!s && !s.classList.contains("splash-hide");
    }

    function origin() {
      var r = fab.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + 6, w: r.width };
    }

    function launch() {
      if (lite() || splashOpen() || document.hidden) return;
      var o = origin();
      if (!o.w) return; // nút đang ẩn
      var narrow = window.innerWidth < 600;
      // Bay chếch sang trái (nút nằm sát mép phải), đỉnh cao 110–190px trên nút
      var rise = (narrow ? 90 : 120) + Math.random() * (narrow ? 60 : 80);
      var drift = -(10 + Math.random() * (narrow ? 50 : 90));
      var frames = 38 + Math.random() * 10;
      rockets.push({
        x: o.x,
        y: o.y,
        vx: drift / frames,
        vy: -(2 * rise) / frames,
        ay: (2 * rise) / (frames * frames),
        t: 0,
        life: frames,
        palette: PALETTES[Math.floor(Math.random() * PALETTES.length)],
      });
      fab.classList.add("fab-launch");
      setTimeout(function () {
        fab.classList.remove("fab-launch");
      }, 450);
      run();
    }

    function burst(x, y, palette) {
      var n = 46 + Math.floor(Math.random() * 18);
      var ring = Math.random() < 0.35; // thỉnh thoảng nổ hình vòng tròn
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2 + Math.random() * 0.15;
        var sp = ring ? 2.6 + Math.random() * 0.3 : 0.8 + Math.random() * 2.6;
        sparks.push({
          x: x,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 55 + Math.random() * 35,
          t: 0,
          c: palette[i % palette.length],
          s: 1.4 + Math.random() * 1.4,
          tw: Math.random() < 0.4, // lấp lánh
        });
      }
      // Lõi sáng
      sparks.push({ x: x, y: y, vx: 0, vy: 0, life: 14, t: 0, c: "#ffffff", s: 9, flash: true });
    }

    function frame() {
      ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      ctx.globalCompositeOperation = "lighter";

      for (var i = rockets.length - 1; i >= 0; i--) {
        var r = rockets[i];
        r.t++;
        r.x += r.vx;
        r.y += r.vy;
        r.vy += r.ay;
        // Đuôi lửa
        for (var k = 0; k < 2; k++) {
          sparks.push({
            x: r.x + (Math.random() - 0.5) * 2,
            y: r.y + 2,
            vx: (Math.random() - 0.5) * 0.4,
            vy: 0.6 + Math.random() * 0.6,
            life: 16 + Math.random() * 10,
            t: 0,
            c: "#ffcf7a",
            s: 1.2,
          });
        }
        ctx.fillStyle = "#fff6d8";
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        if (r.t >= r.life) {
          burst(r.x, r.y, r.palette);
          rockets.splice(i, 1);
        }
      }

      for (var j = sparks.length - 1; j >= 0; j--) {
        var p = sparks[j];
        p.t++;
        if (p.t >= p.life) {
          sparks.splice(j, 1);
          continue;
        }
        p.vx *= 0.97;
        p.vy = p.vy * 0.97 + 0.045;
        p.x += p.vx;
        p.y += p.vy;
        var k2 = 1 - p.t / p.life;
        var alpha = p.flash ? k2 * 0.9 : k2;
        if (p.tw && Math.random() < 0.35) alpha *= 0.2;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.flash ? p.s * (1.4 - k2) + 2 : p.s * (0.5 + 0.5 * k2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      if (rockets.length || sparks.length) {
        requestAnimationFrame(frame);
      } else {
        running = false;
        ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      }
    }

    function run() {
      if (running) return;
      running = true;
      requestAnimationFrame(frame);
    }

    // Nhịp bắn: 2,8–4,5 giây một quả, thỉnh thoảng bắn đôi
    function loop() {
      launch();
      if (Math.random() < 0.3) setTimeout(launch, 320);
      setTimeout(loop, 2800 + Math.random() * 1700);
    }
    setTimeout(loop, 1200);

    var lastHover = 0;
    fab.addEventListener("pointerenter", function () {
      var now = Date.now();
      if (now - lastHover < 900) return;
      lastHover = now;
      launch();
    });

    // Bấm nút → bắn liền 5 quả mini quanh nút (song song với loạt pháo lớn ở extras.js)
    fab.addEventListener("click", function () {
      for (var i = 0; i < 5; i++) setTimeout(launch, i * 140);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
