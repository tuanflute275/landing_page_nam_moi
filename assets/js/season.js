/**
 * season.js — Trang tự đổi theo thời điểm:
 * - Ngày 23 tháng Chạp: dải "Tiễn Ông Công Ông Táo"; ngày cuối năm âm: "Tất niên".
 * - Từ Mùng 1 đến 14 ngày sau Tết: ẩn đồng hồ (đã về 0), hiện "Mùng N Tết" + lời chúc theo ngày.
 * - Huy hiệu con giáp của năm dưới dòng âm lịch.
 * - Chế độ đêm từ 18h đến 5h: nền tối hơn, đèn lồng phát sáng.
 */
(function () {
  "use strict";

  var DAY = 86400000;
  var NUM_VI = ["", "Một", "Hai", "Ba", "Bốn", "Năm", "Sáu", "Bảy", "Tám", "Chín", "Mười"];
  var DAY_WISH_VI = {
    1: "Mùng Một Tết Cha — chúc cả nhà sum vầy, đón lộc đầu xuân",
    2: "Mùng Hai Tết Mẹ — chúc gia đình ấm êm, vạn sự hanh thông",
    3: "Mùng Ba Tết Thầy — chúc học hành tấn tới, công việc thăng tiến",
  };

  function newYearBox() {
    return document.querySelector(".new-year");
  }

  function ensureEl(id, cls, before) {
    var el = document.getElementById(id);
    if (el) return el;
    var box = newYearBox();
    if (!box) return null;
    el = document.createElement("div");
    el.id = id;
    el.className = cls;
    var anchor = before ? box.querySelector(before) : null;
    if (anchor) box.insertBefore(el, anchor);
    else box.appendChild(el);
    return el;
  }

  function lunarOf(date) {
    try {
      return Solar.fromDate(date).getLunar();
    } catch (e) {
      return null;
    }
  }

  // Dải thông báo dịp đặc biệt trước Tết
  function preTetRibbon(now) {
    var today = lunarOf(now);
    var tomorrow = lunarOf(new Date(now.getTime() + DAY));
    if (!today || !tomorrow) return null;
    if (today.getMonth() === 12 && today.getDay() === 23) {
      return "🎏 23 tháng Chạp — Tiễn Ông Công Ông Táo về trời";
    }
    if (tomorrow.getMonth() === 1 && tomorrow.getDay() === 1) {
      return "🧨 Hôm nay Tất niên — chiều cuối năm sum vầy";
    }
    return null;
  }

  function tetMode(now) {
    var target = window.__tetTarget;
    if (!target || now.getTime() < target) return null;
    var n = Math.floor((now.getTime() - target) / DAY) + 1;
    if (n > 14) return null;
    var cc = window.__canChi || "";
    return {
      title: n <= 10 ? "Mùng " + NUM_VI[n] + " Tết " + cc : "Ngày " + n + " tháng Giêng " + cc,
      wish: DAY_WISH_VI[n] || "Chúc bạn năm mới an khang, vạn sự như ý",
    };
  }

  // Xem thử không cần chờ đúng ngày: ?demo=mung1 (mung2, mung3...), ongtao, tatnien, dem
  var DEMO = (new URLSearchParams(location.search).get("demo") || "").toLowerCase();

  function demoNow() {
    var m = /^mung(\d{1,2})$/.exec(DEMO);
    if (m && window.__tetTarget) return new Date(window.__tetTarget + (Number(m[1]) - 1) * DAY + 3600000);
    if (DEMO === "tatnien" && window.__tetTarget) return new Date(window.__tetTarget - DAY + 3600000);
    if (DEMO === "ongtao") {
      try {
        var s = Lunar.fromYmd((window.__tetYear || new Date().getFullYear()) - 1, 12, 23).getSolar();
        return new Date(s.getYear(), s.getMonth() - 1, s.getDay(), 10);
      } catch (e) {}
    }
    return new Date();
  }

  function render() {
    var now = demoNow();
    var box = newYearBox();
    if (!box) return;

    var tet = tetMode(now);
    document.body.classList.toggle("tet-mode", !!tet);
    var tetEl = document.getElementById("tet-banner");
    if (tet) {
      tetEl = ensureEl("tet-banner", "tet-banner", ".controls");
      if (tetEl) {
        tetEl.textContent = "";
        var t = document.createElement("div");
        t.className = "tet-banner-title";
        t.textContent = tet.title;
        var w = document.createElement("div");
        w.className = "tet-banner-wish";
        w.textContent = tet.wish;
        tetEl.appendChild(t);
        tetEl.appendChild(w);
      }
    } else if (tetEl) {
      tetEl.remove();
    }

    var ribbonText = tet ? null : preTetRibbon(now);
    var ribbon = document.getElementById("tet-ribbon");
    if (ribbonText) {
      ribbon = ensureEl("tet-ribbon", "tet-ribbon", ".controls");
      if (ribbon) ribbon.textContent = ribbonText;
    } else if (ribbon) {
      ribbon.remove();
    }

    var chip = ensureEl("zodiac-chip", "zodiac-chip", ".controls");
    if (chip && window.__zodiac) {
      chip.textContent = window.__zodiac + " Xuân " + (window.__canChi || "");
    }

    var h = new Date().getHours();
    document.body.classList.toggle("night", DEMO === "dem" || h >= 18 || h < 5);
  }

  function start() {
    render();
    setInterval(render, 60000);
    document.addEventListener("newyear:arrived", function () {
      setTimeout(render, 1500);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
