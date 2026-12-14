/**
 * micro.js — Micro-interactions: ripple effect, toast notifications, haptic feedback.
 */
(function () {
  "use strict";

  // ---- Ripple Effect trên tất cả button ----
  function createRipple(e) {
    var btn = e.currentTarget;
    var rect = btn.getBoundingClientRect();
    var size = Math.max(rect.width, rect.height);
    var x = e.clientX - rect.left - size / 2;
    var y = e.clientY - rect.top - size / 2;

    var ripple = document.createElement("span");
    ripple.className = "ripple-effect";
    ripple.style.width = ripple.style.height = size + "px";
    ripple.style.left = x + "px";
    ripple.style.top = y + "px";
    btn.appendChild(ripple);

    ripple.addEventListener("animationend", function () {
      ripple.remove();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.addEventListener("click", function (e) {
      var btn = e.target.closest("button, .quiz-option, #xin-xam-btn, #minigame-btn, #banhchung-btn, #lixi-btn, #quiz-btn");
      if (btn) {
        var style = getComputedStyle(btn);
        if (style.position === "static") btn.style.position = "relative";
        if (style.overflow !== "hidden") btn.style.overflow = "hidden";
        createRipple(e);
      }
    });
  });

  // ---- Toast Notification ----
  var toastContainer = null;
  function showToast(message, duration) {
    if (!toastContainer) {
      toastContainer = document.createElement("div");
      toastContainer.id = "toast-container";
      document.body.appendChild(toastContainer);
    }
    var toast = document.createElement("div");
    toast.className = "toast-notification";
    toast.innerHTML = '<i class="fa-solid fa-circle-check"></i> ' + message;
    toastContainer.appendChild(toast);

    requestAnimationFrame(function () {
      toast.classList.add("toast-show");
    });

    setTimeout(function () {
      toast.classList.remove("toast-show");
      toast.classList.add("toast-hide");
      toast.addEventListener("animationend", function () {
        toast.remove();
      });
    }, duration || 2500);
  }

  window.showToast = showToast;

  // ---- Haptic Feedback ----
  window.haptic = function (pattern) {
    if (navigator.vibrate) {
      navigator.vibrate(pattern || 30);
    }
  };
})();
