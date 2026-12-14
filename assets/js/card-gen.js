/**
 * card-gen.js — Tạo thiệp hình ảnh Tết bằng Canvas, tải về dưới dạng PNG.
 */
(function () {
  "use strict";

  var W = 800, H = 1120;

  document.addEventListener("DOMContentLoaded", function () {
    var genBtn = document.getElementById("card-gen-btn");
    var previewEl = document.getElementById("card-preview");
    var downloadBtn = document.getElementById("card-download-btn");
    var nameInput = document.getElementById("share-name-input");
    if (!genBtn) return;

    genBtn.addEventListener("click", function () {
      var name = (nameInput && nameInput.value.trim()) || "Bạn";
      generateCard(name);
    });

    function generateCard(name) {
      var canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext("2d");

      // Background gradient
      var grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#8B0000");
      grad.addColorStop(0.5, "#B22222");
      grad.addColorStop(1, "#8B0000");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Decorative border
      ctx.strokeStyle = "#FFD700";
      ctx.lineWidth = 6;
      ctx.strokeRect(30, 30, W - 60, H - 60);
      ctx.strokeStyle = "rgba(255,215,0,0.4)";
      ctx.lineWidth = 2;
      ctx.strokeRect(45, 45, W - 90, H - 90);

      // Corner decorations
      drawCorner(ctx, 50, 50);
      drawCorner(ctx, W - 50, 50);
      drawCorner(ctx, 50, H - 50);
      drawCorner(ctx, W - 50, H - 50);

      // Cherry blossom decorations
      drawBlossoms(ctx);

      // Title
      ctx.textAlign = "center";
      ctx.fillStyle = "#FFD700";
      ctx.font = "bold 72px 'Dancing Script', Georgia, serif";
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = 10;
      ctx.fillText("Chúc Mừng", W / 2, 200);
      ctx.fillText("Năm Mới", W / 2, 290);
      ctx.shadowBlur = 0;

      // Year
      ctx.font = "bold 120px 'Dancing Script', Georgia, serif";
      ctx.fillStyle = "#FFD700";
      ctx.shadowColor = "rgba(255,215,0,0.3)";
      ctx.shadowBlur = 20;
      ctx.fillText("2027", W / 2, 450);
      ctx.shadowBlur = 0;

      // Lantern emoji
      ctx.font = "80px serif";
      ctx.fillText("🏮", W / 2 - 150, 440);
      ctx.fillText("🏮", W / 2 + 150, 440);

      // Divider
      ctx.strokeStyle = "rgba(255,215,0,0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(200, 520);
      ctx.lineTo(W - 200, 520);
      ctx.stroke();

      // Greeting
      ctx.font = "32px 'Lora', Georgia, serif";
      ctx.fillStyle = "#FFF5E1";
      ctx.shadowColor = "rgba(0,0,0,0.3)";
      ctx.shadowBlur = 5;
      ctx.fillText("Kính gửi: " + truncate(name, 20), W / 2, 600);
      ctx.shadowBlur = 0;

      // Wish text
      ctx.font = "26px 'Lora', Georgia, serif";
      ctx.fillStyle = "rgba(255,245,225,0.9)";
      var lines = [
        "Chúc bạn năm mới an khang thịnh vượng,",
        "vạn sự như ý, tài lộc đầy nhà.",
        "Sức khỏe dồi dào, hạnh phúc tràn đầy.",
      ];
      for (var i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], W / 2, 680 + i * 45);
      }

      // Footer
      ctx.font = "italic 22px 'Lora', Georgia, serif";
      ctx.fillStyle = "rgba(255,215,0,0.7)";
      ctx.fillText("— Đinh Mùi 2027 —", W / 2, 920);

      // Bottom blossom
      ctx.font = "50px serif";
      ctx.fillText("🌸", W / 2 - 60, 1010);
      ctx.fillText("🌼", W / 2, 1000);
      ctx.fillText("🌸", W / 2 + 60, 1010);

      // Show preview
      var dataUrl = canvas.toDataURL("image/png");
      previewEl.innerHTML = '<img src="' + dataUrl + '" alt="Thiệp Tết" class="card-preview-img" />';
      previewEl.classList.remove("hidden");
      downloadBtn.classList.remove("hidden");

      downloadBtn.onclick = function () {
        var link = document.createElement("a");
        link.download = "thiep-tet-" + name.replace(/\s+/g, "-") + ".png";
        link.href = dataUrl;
        link.click();
        if (window.showToast) window.showToast("Đã tải thiệp thành công!");
      };
    }

    function drawCorner(ctx, x, y) {
      ctx.fillStyle = "#FFD700";
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,215,0,0.3)";
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawBlossoms(ctx) {
      ctx.globalAlpha = 0.15;
      ctx.font = "40px serif";
      var positions = [[80, 150], [720, 180], [100, 850], [700, 900], [150, 500], [650, 550]];
      for (var i = 0; i < positions.length; i++) {
        ctx.fillText("🌸", positions[i][0], positions[i][1]);
      }
      ctx.globalAlpha = 1;
    }

    function truncate(str, max) {
      return str.length > max ? str.substring(0, max) + "..." : str;
    }
  });
})();
