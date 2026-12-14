/**
 * card-gen.js — Tạo thiệp hình ảnh Tết bằng Canvas: tải JPG (kèm mã QR mở thiệp online,
 * tiện in kèm thiệp giấy) hoặc tải video ngắn có hoa rơi để đăng story.
 */
(function () {
  "use strict";

  var W = 800, H = 1120;
  var VIDEO_SECONDS = 6;

  document.addEventListener("DOMContentLoaded", function () {
    var previewEl = document.getElementById("card-preview");
    var downloadBtn = document.getElementById("card-download-btn");
    var videoBtn = document.getElementById("card-video-btn");
    if (!previewEl || !downloadBtn) return;

    function loadImg(src) {
      return new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
          resolve(img);
        };
        img.onerror = function () {
          resolve(null);
        };
        img.src = src;
      });
    }

    // Ảnh và font tải sẵn một lần; vẽ thiệp khi đã đủ để không bị thiếu hình / sai font
    var ART = {};
    var assetsReady = Promise.all([
      loadImg("assets/img/bg.jpg"),
      loadImg("assets/img/den_long.png"),
      loadImg("assets/img/dragon.png"),
      loadImg("assets/img/hoa_mai.png"),
      loadImg("assets/img/hoa_dao.png"),
      document.fonts
        ? Promise.all([
            document.fonts.load("700 80px 'Dancing Script'"),
            document.fonts.load("600 30px 'Lora'"),
            document.fonts.load("italic 500 28px 'Lora'"),
          ]).catch(function () {})
        : null,
    ]).then(function (r) {
      ART = { bg: r[0], branch: r[1], lion: r[2], mai: r[3], dao: r[4] };
    });
    var petalImgs = [];
    assetsReady.then(function () {
      petalImgs = [ART.mai, ART.dao].filter(Boolean);
    });

    var lastCard = null;
    var lastName = "";
    var lastUrl = "";
    var renderSeq = 0;

    function showLoading() {
      previewEl.textContent = "";
      var box = document.createElement("div");
      box.className = "card-placeholder card-loading";
      var spin = document.createElement("span");
      spin.className = "card-spinner";
      var txt = document.createElement("span");
      txt.textContent = "Đang vẽ thiệp...";
      box.appendChild(spin);
      box.appendChild(txt);
      previewEl.appendChild(box);
    }

    function showPreview(url, name) {
      previewEl.textContent = "";
      var img = document.createElement("img");
      img.src = url;
      img.alt = "Thiệp Tết gửi " + name;
      img.className = "card-preview-img";
      previewEl.appendChild(img);
    }

    // Gọi từ share.js khi bấm "Tạo thiệp": dùng đúng tên + link vừa tạo để thiệp và link luôn khớp.
    // Vẽ lùi lại một nhịp (sau khi panel cuộn xong) và nén JPG bất đồng bộ để nút bấm không bị khựng.
    var theme = "red";
    var lastArgs = null;

    window.CardGen = {
      render: function (name, link, opts) {
        opts = opts || {};
        lastArgs = { name: name, link: link, rel: opts.rel };
        var seq = ++renderSeq;
        lastName = name;
        lastCard = null;
        showLoading();
        if (videoBtn) videoBtn.classList.toggle("hidden", !canRecord());
        assetsReady.then(function () {
          setTimeout(function () {
            if (seq !== renderSeq) return; // đã bấm tạo thiệp khác trong lúc chờ
            var card = generateCard(name, link, { theme: theme, rel: opts.rel });
            // Thiệp phủ kín nền, không có vùng trong suốt nên xuất JPG được (nhẹ hơn PNG nhiều)
            var done = function (url) {
              if (seq !== renderSeq) return;
              if (lastUrl.indexOf("blob:") === 0) URL.revokeObjectURL(lastUrl);
              lastUrl = url;
              lastCard = card;
              showPreview(url, name);
            };
            if (card.toBlob) {
              card.toBlob(
                function (blob) {
                  done(blob ? URL.createObjectURL(blob) : card.toDataURL("image/jpeg", 0.92));
                },
                "image/jpeg",
                0.92
              );
            } else {
              done(card.toDataURL("image/jpeg", 0.92));
            }
          }, 380);
        });
      },
    };

    // Đổi mẫu thiệp: vẽ lại với cùng tên + link
    document.querySelectorAll(".card-theme").forEach(function (btn) {
      btn.addEventListener("click", function () {
        theme = btn.getAttribute("data-theme") || "red";
        document.querySelectorAll(".card-theme").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        if (lastArgs) window.CardGen.render(lastArgs.name, lastArgs.link, { rel: lastArgs.rel });
      });
    });

    downloadBtn.addEventListener("click", function () {
      if (!lastCard || !lastUrl) {
        if (window.showToast) window.showToast("Thiệp đang được vẽ, đợi chút nhé!");
        return;
      }
      var a = document.createElement("a");
      a.download = "thiep-tet-" + lastName.replace(/\s+/g, "-") + ".jpg";
      a.href = lastUrl;
      a.click();
      if (window.showToast) window.showToast("Đã tải thiệp thành công!");
    });

    if (videoBtn) {
      videoBtn.addEventListener("click", function () {
        if (!lastCard || videoBtn.disabled) return;
        recordVideo(lastCard, lastName);
      });
    }

    function qrCanvas(text) {
      if (typeof QRCode === "undefined") return null;
      var holder = document.createElement("div");
      try {
        new QRCode(holder, {
          text: text,
          width: 256,
          height: 256,
          colorDark: "#3a0c0c",
          colorLight: "#ffffff",
          correctLevel: QRCode.CorrectLevel.M,
        });
      } catch (e) {
        return null;
      }
      return holder.querySelector("canvas");
    }

    // Ba mẫu thiệp: màu nền, chữ tiêu đề (dải 3 màu), viền/hoạ tiết, chữ thường
    var THEMES = {
      red: {
        bg: "image",
        base: ["#8b0000", "#8b0000"],
        vig: ["rgba(120, 12, 10, 0.35)", "rgba(70, 6, 6, 0.72)", "rgba(22, 2, 2, 0.92)"],
        gold: ["#fff6cc", "#ffd76a", "#d9962b"],
        glow: "rgba(255, 190, 60, 0.55)",
        shadow2: "rgba(0, 0, 0, 0.45)",
        ray: "255, 215, 106",
        accent: "#ffd76a",
        kicker: "rgba(255, 220, 150, 0.85)",
        sub: "#ffe2a8",
        salute: "rgba(255, 235, 210, 0.8)",
        ink: "#fdf1de",
        inkShadow: "rgba(0, 0, 0, 0.6)",
      },
      pink: {
        bg: "gradient",
        base: ["#fff3f6", "#f6a5bd"],
        vig: ["rgba(255, 255, 255, 0)", "rgba(255, 170, 195, 0.12)", "rgba(150, 30, 75, 0.38)"],
        gold: ["#ff7aa2", "#d81b60", "#8e0e3c"],
        glow: "rgba(255, 120, 160, 0.4)",
        shadow2: "rgba(120, 0, 40, 0.2)",
        ray: "216, 27, 96",
        accent: "#c2185b",
        kicker: "rgba(140, 20, 60, 0.8)",
        sub: "#a3154a",
        salute: "rgba(120, 20, 50, 0.75)",
        ink: "#5a0f2b",
        inkShadow: "rgba(255, 255, 255, 0.7)",
      },
      night: {
        bg: "night",
        base: ["#1b2a5c", "#05081a"],
        vig: ["rgba(30, 40, 90, 0)", "rgba(10, 15, 40, 0.35)", "rgba(2, 4, 12, 0.85)"],
        gold: ["#fff6cc", "#ffd76a", "#d9962b"],
        glow: "rgba(255, 200, 90, 0.55)",
        shadow2: "rgba(0, 0, 0, 0.5)",
        ray: "255, 215, 106",
        accent: "#ffd76a",
        kicker: "rgba(255, 220, 150, 0.85)",
        sub: "#ffe2a8",
        salute: "rgba(220, 225, 255, 0.8)",
        ink: "#eef1ff",
        inkShadow: "rgba(0, 0, 0, 0.6)",
      },
    };
    var T = THEMES.red;

    function drawBackground(ctx) {
      if (T.bg === "image" && ART.bg) {
        drawCover(ctx, ART.bg, W, H);
      } else if (T.bg === "night") {
        var g = ctx.createRadialGradient(W / 2, H * 0.35, 40, W / 2, H * 0.5, H * 0.8);
        g.addColorStop(0, T.base[0]);
        g.addColorStop(1, T.base[1]);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // Sao trời cố định (giả ngẫu nhiên) để mỗi lần vẽ giống nhau
        var seed = 7;
        var rnd = function () {
          seed = (seed * 9301 + 49297) % 233280;
          return seed / 233280;
        };
        for (var i = 0; i < 120; i++) {
          ctx.fillStyle = "rgba(255, 245, 220," + (0.25 + rnd() * 0.6) + ")";
          ctx.beginPath();
          ctx.arc(rnd() * W, rnd() * H * 0.75, rnd() * 1.6 + 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        var lg = ctx.createLinearGradient(0, 0, 0, H);
        lg.addColorStop(0, T.base[0]);
        lg.addColorStop(1, T.base[1]);
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    function goldFill(ctx, top, bottom) {
      var g = ctx.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, T.gold[0]);
      g.addColorStop(0.45, T.gold[1]);
      g.addColorStop(1, T.gold[2]);
      return g;
    }

    // Chữ vàng ánh kim có quầng sáng
    function goldText(ctx, text, x, y, size, font) {
      ctx.save();
      ctx.font = font;
      ctx.shadowColor = T.glow;
      ctx.shadowBlur = size * 0.35;
      ctx.fillStyle = goldFill(ctx, y - size * 0.8, y + size * 0.15);
      ctx.fillText(text, x, y);
      ctx.shadowColor = T.shadow2;
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    // Thu nhỏ cỡ chữ đến khi vừa chiều rộng cho phép
    function fitFont(ctx, text, maxW, size, minSize, tpl) {
      for (; size > minSize; size -= 2) {
        ctx.font = tpl(size);
        if (ctx.measureText(text).width <= maxW) break;
      }
      ctx.font = tpl(size);
      return size;
    }

    function drawCover(ctx, img, w, h) {
      var s = Math.max(w / img.width, h / img.height);
      var sw = w / s, sh = h / s;
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
    }

    function sunburst(ctx, cx, cy, r) {
      ctx.save();
      ctx.translate(cx, cy);
      var rays = 40;
      for (var i = 0; i < rays; i++) {
        var a = (i / rays) * Math.PI * 2;
        var g = ctx.createLinearGradient(0, 0, Math.cos(a) * r, Math.sin(a) * r);
        g.addColorStop(0, "rgba(" + T.ray + ", 0.16)");
        g.addColorStop(1, "rgba(" + T.ray + ", 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, a - 0.035, a + 0.035);
        ctx.closePath();
        ctx.fill();
      }
      var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.6);
      glow.addColorStop(0, "rgba(" + T.ray + ", 0.26)");
      glow.addColorStop(1, "rgba(" + T.ray + ", 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function ornamentLine(ctx, cx, y, half) {
      ctx.save();
      var gl = ctx.createLinearGradient(cx - half, 0, cx - 18, 0);
      gl.addColorStop(0, "rgba(" + T.ray + ", 0)");
      gl.addColorStop(1, "rgba(" + T.ray + ", 0.85)");
      ctx.fillStyle = gl;
      ctx.fillRect(cx - half, y - 1, half - 18, 2);
      var gr = ctx.createLinearGradient(cx + 18, 0, cx + half, 0);
      gr.addColorStop(0, "rgba(" + T.ray + ", 0.85)");
      gr.addColorStop(1, "rgba(" + T.ray + ", 0)");
      ctx.fillStyle = gr;
      ctx.fillRect(cx + 18, y - 1, half - 18, 2);
      ctx.translate(cx, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = T.accent;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
    }

    function cornerOrnament(ctx, x, y, sx, sy) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      ctx.strokeStyle = T.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 46);
      ctx.lineTo(0, 0);
      ctx.lineTo(46, 0);
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(10, 30);
      ctx.lineTo(10, 10);
      ctx.lineTo(30, 10);
      ctx.stroke();
      ctx.fillStyle = T.accent;
      ctx.beginPath();
      ctx.arc(10, 10, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function generateCard(name, link, opts) {
      opts = opts || {};
      T = THEMES[opts.theme] || THEMES.red;
      var G = window.TetGreetings;
      var year = String(window.__tetYear || 2027);
      var canChi = window.__canChi || "Đinh Mùi";
      var canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext("2d");
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";

      // Nền theo mẫu thiệp, phủ lớp tối dần ra mép để chữ nổi
      drawBackground(ctx);
      var vg = ctx.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.5, H * 0.75);
      vg.addColorStop(0, T.vig[0]);
      vg.addColorStop(0.6, T.vig[1]);
      vg.addColorStop(1, T.vig[2]);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);

      sunburst(ctx, W / 2, 300, 460);

      // Khung viền vàng kép + hoa văn góc
      ctx.strokeStyle = "rgba(" + T.ray + ", 0.9)";
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.strokeStyle = "rgba(" + T.ray + ", 0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, 36, W - 72, H - 72);
      cornerOrnament(ctx, 46, H - 46, 1, -1);
      cornerOrnament(ctx, W - 46, H - 46, -1, -1);

      // Cánh hoa rải nhẹ quanh mép
      var spots = [[90, 470, 26], [712, 520, 22], [70, 700, 20], [735, 760, 28], [690, 300, 18], [330, 905, 20], [470, 975, 16], [395, 1045, 22]];
      spots.forEach(function (p, i) {
        var img = i % 2 ? ART.dao : ART.mai;
        if (!img) return;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.translate(p[0], p[1]);
        ctx.rotate(i * 0.9);
        ctx.drawImage(img, -p[2], -p[2], p[2] * 2, p[2] * 2);
        ctx.restore();
      });

      // Cành đào treo đèn lồng ở hai góc trên (vắt qua khung)
      if (ART.branch) {
        var bw = 290, bh = (bw * ART.branch.height) / ART.branch.width;
        ctx.save();
        ctx.drawImage(ART.branch, -14, -10, bw, bh);
        ctx.translate(W + 14, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(ART.branch, 0, -10, bw, bh);
        ctx.restore();
      } else {
        cornerOrnament(ctx, 46, 46, 1, 1);
        cornerOrnament(ctx, W - 46, 46, -1, 1);
      }

      // Tiêu đề
      ctx.font = "600 20px 'Lora', Georgia, serif";
      ctx.fillStyle = T.kicker;
      ctx.save();
      if ("letterSpacing" in ctx) ctx.letterSpacing = "8px";
      ctx.fillText("THIỆP CHÚC XUÂN", W / 2, 226);
      ctx.restore();
      goldText(ctx, "Chúc Mừng", W / 2, 300, 64, "700 64px 'Dancing Script', Georgia, serif");
      goldText(ctx, "Năm Mới", W / 2, 408, 118, "700 118px 'Dancing Script', Georgia, serif");

      ctx.font = "600 28px 'Lora', Georgia, serif";
      ctx.fillStyle = T.sub;
      ctx.fillText("Xuân " + canChi + " · " + year, W / 2, 470);
      ornamentLine(ctx, W / 2, 505, 210);

      // Người nhận
      ctx.font = "italic 500 24px 'Lora', Georgia, serif";
      ctx.fillStyle = T.salute;
      ctx.fillText(G ? G.salute(opts.rel) : "Thân gửi", W / 2, 560);
      var nameSize = fitFont(ctx, name, W - 200, 84, 40, function (s) {
        return "700 " + s + "px 'Dancing Script', Georgia, serif";
      });
      goldText(ctx, name, W / 2, 640, nameSize, ctx.font);

      // Lời chúc
      ctx.font = "italic 500 26px 'Lora', Georgia, serif";
      ctx.fillStyle = T.ink;
      ctx.shadowColor = T.inkShadow;
      ctx.shadowBlur = 6;
      (G ? G.cardLines(opts.rel) : ["Chúc bạn năm mới an khang thịnh vượng,", "vạn sự như ý, tài lộc đầy nhà,", "sức khoẻ dồi dào, hạnh phúc tràn đầy."]).forEach(
        function (line, i) {
          ctx.fillText(line, W / 2, 712 + i * 40);
        }
      );
      ctx.shadowBlur = 0;

      // Lân góc dưới trái
      if (ART.lion) {
        var lw = 175, lh = (lw * ART.lion.height) / ART.lion.width;
        // Bóng đổ vẽ bằng một vệt elip mờ thay cho shadowBlur trên ảnh (rất chậm)
        var sh = ctx.createRadialGradient(52 + lw / 2, H - 46, 4, 52 + lw / 2, H - 46, lw * 0.55);
        sh.addColorStop(0, "rgba(0,0,0,0.45)");
        sh.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = sh;
        ctx.fillRect(52 - 20, H - 90, lw + 40, 70);
        ctx.drawImage(ART.lion, 52, H - 40 - lh, lw, lh);
      }

      // Mã QR góc dưới phải — in thiệp giấy thì người nhận quét để xem bản có nhạc, pháo hoa
      var qr = qrCanvas(link);
      if (qr) {
        var bs = 168, bx = W - 70 - bs, by = H - 92 - bs;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = 16;
        ctx.fillStyle = "#ffffff";
        roundRect(ctx, bx, by, bs, bs, 14);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = T.accent;
        ctx.lineWidth = 3;
        roundRect(ctx, bx - 5, by - 5, bs + 10, bs + 10, 18);
        ctx.stroke();
        ctx.drawImage(qr, bx + 12, by + 12, bs - 24, bs - 24);
        ctx.font = "600 17px 'Lora', Georgia, serif";
        ctx.fillStyle = T.sub;
        ctx.fillText("Quét để mở thiệp", bx + bs / 2, by + bs + 32);
      }

      return canvas;
    }

    function canRecord() {
      return !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && pickMime());
    }

    function pickMime() {
      if (!window.MediaRecorder) return "";
      var types = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
      for (var i = 0; i < types.length; i++) {
        if (MediaRecorder.isTypeSupported(types[i])) return types[i];
      }
      return "";
    }

    // Quay video: thiệp phóng nhẹ, hoa mai đào rơi, vệt sáng quét qua tiêu đề
    function recordVideo(card, name) {
      var mime = pickMime();
      var canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext("2d");
      var petals = [];
      for (var i = 0; i < 22; i++) {
        petals.push({
          x: Math.random() * W,
          y: Math.random() * -H,
          s: 22 + Math.random() * 26,
          v: 2 + Math.random() * 3,
          r: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.06,
          img: petalImgs[i % 2],
        });
      }

      var stream = canvas.captureStream(30);
      var recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 });
      var chunks = [];
      recorder.ondataavailable = function (e) {
        if (e.data && e.data.size) chunks.push(e.data);
      };
      recorder.onstop = function () {
        var blob = new Blob(chunks, { type: mime.split(";")[0] });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "thiep-tet-" + name.replace(/\s+/g, "-") + (mime.indexOf("mp4") !== -1 ? ".mp4" : ".webm");
        a.click();
        setTimeout(function () {
          URL.revokeObjectURL(a.href);
        }, 5000);
        videoBtn.disabled = false;
        videoBtn.innerHTML = '<i class="fa-solid fa-film"></i> Tải video';
        if (window.showToast) window.showToast("Đã tải video thiệp!");
      };

      videoBtn.disabled = true;
      videoBtn.textContent = "Đang quay... 0%";
      var start = performance.now();
      var total = VIDEO_SECONDS * 1000;
      recorder.start();

      (function frame(now) {
        var t = Math.min(1, (now - start) / total);
        var zoom = 1 + t * 0.05;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(zoom, zoom);
        ctx.drawImage(card, -W / 2, -H / 2);
        ctx.restore();

        // Vệt sáng quét chéo qua phần tiêu đề
        var sx = -300 + ((now - start) % 2500) / 2500 * (W + 600);
        var g = ctx.createLinearGradient(sx - 120, 0, sx + 120, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,240,200,0.28)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 120, W, 360);

        petals.forEach(function (p) {
          p.y += p.v;
          p.x += Math.sin((now + p.s * 50) / 600) * 0.8;
          p.r += p.vr;
          if (p.y > H + 40) {
            p.y = -40;
            p.x = Math.random() * W;
          }
          if (!p.img || !p.img.complete || !p.img.naturalWidth) return;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.r);
          ctx.drawImage(p.img, -p.s / 2, -p.s / 2, p.s, p.s);
          ctx.restore();
        });

        videoBtn.textContent = "Đang quay... " + Math.round(t * 100) + "%";
        if (t < 1) requestAnimationFrame(frame);
        else recorder.stop();
      })(start);
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

  });
})();
