/**
 * parallax.js — Chiều sâu 3D cho trang chính: nền, đèn lồng, chữ, lân và gia đình
 * trôi theo các tốc độ khác nhau khi rê chuột (máy tính) hoặc nghiêng điện thoại.
 * Mỗi lớp đọc biến --px/--py trên .holder (xem custom.css).
 */
(function () {
  "use strict";

  var holder = document.querySelector(".holder");
  if (!holder) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var target = { x: 0, y: 0 };
  var cur = { x: 0, y: 0 };
  var raf = 0;

  function clamp(v) {
    return Math.max(-1, Math.min(1, v));
  }

  function loop() {
    cur.x += (target.x - cur.x) * 0.08;
    cur.y += (target.y - cur.y) * 0.08;
    holder.style.setProperty("--px", cur.x.toFixed(4));
    holder.style.setProperty("--py", cur.y.toFixed(4));
    if (Math.abs(target.x - cur.x) > 0.001 || Math.abs(target.y - cur.y) > 0.001) {
      raf = requestAnimationFrame(loop);
    } else {
      raf = 0;
    }
  }

  function setTarget(x, y) {
    if (window.isLiteMode) {
      x = 0;
      y = 0;
    }
    target.x = clamp(x);
    target.y = clamp(y);
    if (!raf) raf = requestAnimationFrame(loop);
  }

  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    window.addEventListener("mousemove", function (e) {
      setTarget((e.clientX / window.innerWidth - 0.5) * 2, (e.clientY / window.innerHeight - 0.5) * 2);
    });
    document.addEventListener("mouseleave", function () {
      setTarget(0, 0);
    });
  }

  // Điện thoại: lấy tư thế cầm máy lúc đầu làm mốc, nghiêng lệch khỏi mốc thì cảnh trôi theo
  var base = null;
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    if (!base) base = { beta: e.beta, gamma: e.gamma };
    setTarget((e.gamma - base.gamma) / 20, (e.beta - base.beta) / 20);
  }

  function listenTilt() {
    window.addEventListener("deviceorientation", onTilt);
  }

  var DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === "function") {
    // iOS chỉ cho xin quyền cảm biến trong một thao tác chạm — dùng nút "Mở Thiệp"
    var btn = document.getElementById("splash-open-btn");
    if (btn) {
      btn.addEventListener("click", function () {
        DOE.requestPermission()
          .then(function (state) {
            if (state === "granted") listenTilt();
          })
          .catch(function () {});
      });
    }
  } else if (DOE) {
    listenTilt();
  }

  window.addEventListener("orientationchange", function () {
    base = null;
  });
})();
