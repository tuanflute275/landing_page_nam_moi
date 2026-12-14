/**
 * dashboard-chart.js — Biểu đồ cột lượt truy cập theo ngày (30 ngày, giờ Việt Nam).
 * Một chuỗi số liệu nên không có chú thích; cột mảnh bo đầu, lưới mờ, ghi số ở ngày cao nhất,
 * di chuột / focus vào cột để xem số, có bảng thay thế. Mọi chữ gán bằng textContent.
 */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var DAYS = 30;
  var lastRows = [];

  function el(name, attrs, parent) {
    var node = document.createElementNS(SVG_NS, name);
    Object.keys(attrs || {}).forEach(function (k) {
      node.setAttribute(k, attrs[k]);
    });
    if (parent) parent.appendChild(node);
    return node;
  }

  function dayKey(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  // Đủ 30 ngày liên tục, ngày không có lượt nào là 0
  function fillDays(rows) {
    var map = {};
    (rows || []).forEach(function (r) {
      map[r.day] = Number(r.count) || 0;
    });
    var out = [];
    var today = new Date();
    for (var i = DAYS - 1; i >= 0; i--) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      var key = dayKey(d);
      out.push({ key: key, date: d, count: map[key] || 0 });
    }
    return out;
  }

  function niceMax(v) {
    if (v <= 5) return 5;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * p >= v) return steps[i] * p;
    return 10 * p;
  }

  function fmt(n) {
    return Number(n).toLocaleString("vi-VN");
  }

  function label(d) {
    return d.getDate() + "/" + (d.getMonth() + 1);
  }

  function render(rows) {
    lastRows = rows;
    var host = document.getElementById("visits-chart");
    var tip = document.getElementById("chart-tooltip");
    if (!host) return;
    var data = fillDays(rows);
    var W = Math.max(320, host.clientWidth || 640);
    var H = 220;
    var m = { top: 22, right: 12, bottom: 28, left: 40 };
    var pw = W - m.left - m.right;
    var ph = H - m.top - m.bottom;
    var max = niceMax(Math.max.apply(null, data.map(function (d) { return d.count; })) || 0);
    var band = pw / data.length;
    var barW = Math.min(24, Math.max(3, band - 2)); // tối đa 24px, chừa khe 2px
    var y = function (v) {
      return m.top + ph - (v / max) * ph;
    };

    host.textContent = "";
    var svg = el("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H }, host);

    // Lưới + nhãn trục tung: 0, 1/2, max
    [0, max / 2, max].forEach(function (v) {
      var yy = Math.round(y(v)) + 0.5;
      el("line", { x1: m.left, x2: W - m.right, y1: yy, y2: yy, class: v === 0 ? "axis" : "grid" }, svg);
      var t = el("text", { x: m.left - 8, y: yy + 4, "text-anchor": "end", class: "tick" }, svg);
      t.textContent = fmt(Math.round(v));
    });

    // Nhãn ngày: khoảng 6 mốc để không chồng chữ
    var every = Math.ceil(data.length / 6);
    data.forEach(function (d, i) {
      if ((data.length - 1 - i) % every !== 0) return;
      var t = el("text", { x: m.left + band * i + band / 2, y: H - 8, "text-anchor": "middle", class: "tick" }, svg);
      t.textContent = label(d.date);
    });

    var peak = data.reduce(function (a, b) {
      return b.count > a.count ? b : a;
    }, data[0]);

    data.forEach(function (d, i) {
      var x = m.left + band * i + (band - barW) / 2;
      var h = Math.max(0, y(0) - y(d.count));
      var g = el("g", { class: "bar", tabindex: "0" }, svg);
      g.setAttribute("aria-label", label(d.date) + ": " + fmt(d.count) + " người truy cập");
      // Vùng bấm rộng bằng cả dải, cao hết vùng vẽ
      el("rect", { x: m.left + band * i, y: m.top, width: band, height: ph, class: "hit" }, g);
      if (h > 0) {
        // Đầu cột bo 4px, chân cột vuông trên trục
        var r = Math.min(4, barW / 2, h);
        var top = y(d.count);
        var path =
          "M" + x + "," + y(0) +
          "V" + (top + r) +
          "Q" + x + "," + top + " " + (x + r) + "," + top +
          "H" + (x + barW - r) +
          "Q" + (x + barW) + "," + top + " " + (x + barW) + "," + (top + r) +
          "V" + y(0) + "Z";
        el("path", { d: path, class: "col" }, g);
      }
      var show = function () {
        g.classList.add("on");
        tip.textContent = "";
        var v = document.createElement("strong");
        v.textContent = fmt(d.count);
        var s = document.createElement("span");
        s.textContent = " người · " + d.date.toLocaleDateString("vi-VN", { weekday: "short", day: "numeric", month: "numeric" });
        tip.appendChild(v);
        tip.appendChild(s);
        tip.hidden = false;
        // Toạ độ tính trong khung biểu đồ (tooltip đặt tuyệt đối trong .chart-card)
        tip.style.left = host.offsetLeft + Math.min(Math.max(x + barW / 2, 70), W - 70) + "px";
        tip.style.top = host.offsetTop + Math.max(0, y(d.count) - 40) + "px";
      };
      var hide = function () {
        g.classList.remove("on");
        tip.hidden = true;
      };
      g.addEventListener("pointerenter", show);
      g.addEventListener("pointerleave", hide);
      g.addEventListener("focus", show);
      g.addEventListener("blur", hide);
    });

    // Ghi số ở ngày cao nhất (một nhãn duy nhất)
    if (peak && peak.count > 0) {
      var pi = data.indexOf(peak);
      var pl = el("text", { x: m.left + band * pi + band / 2, y: y(peak.count) - 6, "text-anchor": "middle", class: "peak" }, svg);
      pl.textContent = fmt(peak.count);
    }

    // Bảng thay thế
    var tbody = document.querySelector("#visits-table tbody");
    if (tbody) {
      tbody.textContent = "";
      data
        .slice()
        .reverse()
        .forEach(function (d) {
          var tr = document.createElement("tr");
          var a = document.createElement("td");
          a.textContent = d.date.toLocaleDateString("vi-VN");
          var b = document.createElement("td");
          b.textContent = fmt(d.count);
          tr.appendChild(a);
          tr.appendChild(b);
          tbody.appendChild(tr);
        });
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.getElementById("chart-table-toggle");
    var table = document.getElementById("visits-table");
    var chart = document.getElementById("visits-chart");
    if (toggle) {
      toggle.addEventListener("click", function () {
        var showTable = table.hidden;
        table.hidden = !showTable;
        chart.hidden = showTable;
        toggle.setAttribute("aria-pressed", showTable ? "true" : "false");
        toggle.textContent = showTable ? "Xem biểu đồ" : "Xem dạng bảng";
      });
    }
    var t;
    window.addEventListener("resize", function () {
      clearTimeout(t);
      t = setTimeout(function () {
        render(lastRows);
      }, 150);
    });
  });

  window.DashboardChart = { render: render };
})();
