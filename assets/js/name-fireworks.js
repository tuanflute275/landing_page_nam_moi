/**
 * name-fireworks.js — Link có ?to=Tên: sau khi mở thiệp, một quả pháo bay lên rồi nổ
 * thành chữ tên người nhận trên trời, giữ lấp lánh một lúc rồi rơi tan.
 */
(function () {
  "use strict";

  var name = (new URLSearchParams(location.search).get("to") || "").trim().slice(0, 24);
  if (!name) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var MAX_POINTS = 650;

  // Lấy toạ độ các điểm tạo nên chữ bằng cách vẽ chữ lên canvas ẩn rồi đọc điểm ảnh
  function textPoints(text, W, H) {
    var c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    var g = c.getContext("2d");
    var size = Math.min(150, Math.max(48, W * 0.16));
    var font = function (s) {
      return "700 " + s + "px 'Dancing Script', 'Lora', serif";
    };
    g.font = font(size);
    while (size > 36 && g.measureText(text).width > W * 0.86) {
      size -= 4;
      g.font = font(size);
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    var cy = Math.max(size * 0.8, H * 0.2);
    g.fillText(text, W / 2, cy);

    var data = g.getImageData(0, 0, W, H).data;
    var step = Math.max(3, Math.round(size / 22));
    var pts = [];
    for (var y = 0; y < H; y += step) {
      for (var x = 0; x < W; x += step) {
        if (data[(y * W + x) * 4 + 3] > 128) pts.push({ x: x, y: y });
      }
    }
    // Quá nhiều điểm thì lấy mẫu đều cho nhẹ
    if (pts.length > MAX_POINTS) {
      var k = pts.length / MAX_POINTS;
      var out = [];
      for (var i = 0; i < MAX_POINTS; i++) out.push(pts[Math.floor(i * k)]);
      pts = out;
    }
    return { pts: pts, cy: cy };
  }

  function launch() {
    if (window.isLiteMode) return;
    var W = window.innerWidth;
    var H = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var canvas = document.createElement("canvas");
    canvas.id = "name-fireworks";
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var shape = textPoints(name, W, H);
    if (!shape.pts.length) return canvas.remove();
    var ox = W / 2;
    var oy = shape.cy;
    var parts = shape.pts.map(function (p) {
      return {
        tx: p.x,
        ty: p.y,
        x: ox,
        y: oy,
        vx: 0,
        vy: 0,
        hue: 38 + Math.random() * 18,
        tw: Math.random() * Math.PI * 2,
        delay: Math.random() * 0.25,
      };
    });

    var RISE = 900;
    var FORM = 1100;
    var HOLD = 2600;
    var FALL = 1800;
    var start = performance.now();
    var burstDone = false;

    function ease(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    (function frame(now) {
      var t = now - start;
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      if (t < RISE) {
        // Quả pháo bay lên từ đáy màn hình
        var k = ease(t / RISE);
        var ry = H - (H - oy) * k;
        ctx.fillStyle = "rgba(255, 230, 160, 0.95)";
        ctx.beginPath();
        ctx.arc(ox, ry, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 180, 80, 0.35)";
        ctx.fillRect(ox - 1, ry, 2, 26);
      } else {
        if (!burstDone) {
          burstDone = true;
          if (window.SFX) window.SFX.play("cracker");
          if (window.haptic) window.haptic(40);
        }
        var tb = t - RISE;
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i];
          var alpha = 1;
          if (tb < FORM) {
            var f = ease(Math.max(0, Math.min(1, (tb / FORM - p.delay) / (1 - p.delay))));
            p.x = ox + (p.tx - ox) * f;
            p.y = oy + (p.ty - oy) * f;
          } else if (tb < FORM + HOLD) {
            p.x = p.tx;
            p.y = p.ty;
          } else {
            // Rơi tan: trọng lực + trôi nhẹ
            if (!p.vy) {
              p.vx = (Math.random() - 0.5) * 1.2;
              p.vy = Math.random() * 0.6;
            }
            p.vy += 0.06;
            p.x += p.vx;
            p.y += p.vy;
            alpha = Math.max(0, 1 - (tb - FORM - HOLD) / FALL);
          }
          var twinkle = 0.65 + 0.35 * Math.sin(now / 140 + p.tw);
          ctx.fillStyle = "hsla(" + p.hue + ",100%," + (62 + twinkle * 18) + "%," + alpha * twinkle + ")";
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (t < RISE + FORM + HOLD + FALL) requestAnimationFrame(frame);
      else canvas.remove();
    })(start);
  }

  function whenSplashClosed(cb) {
    var splash = document.getElementById("splash-screen");
    if (!splash || splash.classList.contains("splash-hide")) return cb();
    var obs = new MutationObserver(function () {
      if (!splash.classList.contains("splash-hide")) return;
      obs.disconnect();
      cb();
    });
    obs.observe(splash, { attributes: true, attributeFilter: ["class"] });
  }

  document.addEventListener("DOMContentLoaded", function () {
    whenSplashClosed(function () {
      var go = function () {
        setTimeout(launch, 700);
      };
      // Đợi font thư pháp sẵn sàng để chữ trên trời đúng nét
      if (document.fonts && document.fonts.load) {
        document.fonts.load("700 80px 'Dancing Script'").then(go, go);
      } else {
        go();
      }
    });
  });
})();
