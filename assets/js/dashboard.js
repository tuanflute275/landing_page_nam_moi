document.addEventListener("DOMContentLoaded", function () {
  "use strict";

  var loginView = document.getElementById("login-view");
  var dashboardView = document.getElementById("dashboard-view");
  var loginForm = document.getElementById("login-form");
  var loginError = document.getElementById("login-error");
  var logoutBtn = document.getElementById("logout-btn");
  var tableBody = document.getElementById("logs-tbody");
  var summaryEl = document.getElementById("summary-cards");
  var filterButtons = document.querySelectorAll(".filter-btn");
  var pageInfo = document.getElementById("page-info");
  var prevBtn = document.getElementById("prev-page");
  var nextBtn = document.getElementById("next-page");

  var previewBadge = document.getElementById("preview-badge");
  var wishList = document.getElementById("wish-admin-list");
  var wishCount = document.getElementById("wish-admin-count");
  var wishReload = document.getElementById("wish-admin-reload");

  var state = { type: "", page: 1, pageSize: 50, totalPages: 1, previewMode: false };

  var TYPE_LABELS = {
    visit: "Truy cập",
    personalize_open: "Mở link riêng",
    interaction: "Tương tác",
  };

  // Dữ liệu mẫu dùng khi đăng nhập bằng mật khẩu "0" (xem giao diện, không
  // gọi API — chạy được cả khi mở qua Live Server / server tĩnh, không cần
  // backend/Turso thật).
  var MOCK_ROWS = [
    { id: 1, type: "visit", event: null, name: null, path: "/index.html", ip: "203.0.113.10", user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", created_at: "2027-02-06 00:00:05" },
    { id: 2, type: "personalize_open", event: null, name: "Minh", path: "/index.html", ip: "203.0.113.11", user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", created_at: "2027-02-05 23:58:40" },
    { id: 3, type: "interaction", event: "xin_xam_open", name: null, path: "/index.html", ip: "203.0.113.12", user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", created_at: "2027-02-05 23:55:12" },
    { id: 4, type: "interaction", event: "share_generate_link", name: null, path: "/index.html", ip: "203.0.113.13", user_agent: "Mozilla/5.0 (Android 14)", created_at: "2027-02-05 23:50:03" },
    { id: 5, type: "personalize_open", event: null, name: "Lan", path: "/index.html", ip: "203.0.113.14", user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", created_at: "2027-02-05 23:40:21" },
    { id: 6, type: "visit", event: null, name: null, path: "/firework.html", ip: "203.0.113.15", user_agent: "Mozilla/5.0 (iPad; CPU OS 17_0)", created_at: "2027-02-05 23:30:00" },
    { id: 7, type: "interaction", event: "change_song", name: null, path: "/index.html", ip: "203.0.113.16", user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", created_at: "2027-02-05 23:20:47" },
  ];
  var MOCK_SUMMARY = {
    byType: [
      { type: "visit", count: 128 },
      { type: "personalize_open", count: 34 },
      { type: "interaction", count: 76 },
    ],
    uniquePersonalizedNames: 21,
    wishCount: 3,
    visitsByDay: (function () {
      // 30 ngày mẫu — chỉ dùng ở chế độ xem thử (mật khẩu "0"), không phải số liệu thật
      var out = [];
      var today = new Date();
      for (var i = 29; i >= 0; i--) {
        var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        var key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
        out.push({ day: key, count: Math.round(6 + 4 * Math.sin(i / 3) + (29 - i) * 0.9) });
      }
      return out;
    })(),
    byEvent: [
      { event: "share_generate_link", count: 18 },
      { event: "reply_open", count: 6 },
      { event: "secret_open", count: 4 },
      { event: "card_download", count: 9 },
    ],
  };
  var MOCK_WISHES = [
    { id: 3, name: "Minh", message: "Chúc cả nhà năm mới an khang!", created_at: "2027-02-06 00:02:11" },
    { id: 2, name: "Lan", message: "Thiệp đẹp quá, năm mới vui vẻ nha!", created_at: "2027-02-05 23:59:40" },
    { id: 1, name: "Hùng", message: "Vạn sự như ý 🎉", created_at: "2027-02-05 23:45:02" },
  ];

  var bootView = document.getElementById("boot-view");

  function showLogin() {
    bootView.classList.add("hidden");
    loginView.classList.remove("hidden");
    dashboardView.classList.add("hidden");
  }

  function showDashboard() {
    bootView.classList.add("hidden");
    loginView.classList.add("hidden");
    dashboardView.classList.remove("hidden");
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function fmtDate(s) {
    if (!s) return "";
    return s.replace("T", " ").replace("Z", "");
  }

  function renderRows(rows) {
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="8" class="empty-row">Chưa có dữ liệu</td></tr>';
      updateBulk();
      return;
    }
    tableBody.innerHTML = rows
      .map(function (r) {
        return (
          '<tr data-id="' + escapeHtml(r.id) + '">' +
          '<td class="col-check"><input type="checkbox" class="row-check" value="' + escapeHtml(r.id) + '" aria-label="Chọn dòng này" /></td>' +
          "<td>" + escapeHtml(fmtDate(r.created_at)) + "</td>" +
          '<td><span class="type-badge type-' + escapeHtml(r.type) + '">' + escapeHtml(TYPE_LABELS[r.type] || r.type) + "</span></td>" +
          "<td>" + escapeHtml(r.event || "-") + "</td>" +
          "<td>" + escapeHtml(r.name || "-") + "</td>" +
          "<td>" + escapeHtml(r.path || "-") + "</td>" +
          "<td>" + escapeHtml(r.ip || "-") + "</td>" +
          '<td class="ua-cell" title="' + escapeHtml(r.user_agent || "") + '">' + escapeHtml(r.user_agent || "-") + "</td>" +
          "</tr>"
        );
      })
      .join("");
    updateBulk();
  }

  // ---- Sổ lưu bút: xem và xoá lời chúc ----
  function renderWishes(rows) {
    wishCount.textContent = "(" + rows.length + " mới nhất)";
    wishList.textContent = "";
    if (!rows.length) {
      var empty = document.createElement("li");
      empty.className = "wish-admin-empty";
      empty.textContent = "Chưa có lời chúc nào.";
      wishList.appendChild(empty);
      return;
    }
    rows.forEach(function (w) {
      var li = document.createElement("li");
      var body = document.createElement("div");
      body.className = "wish-admin-body";
      var msg = document.createElement("p");
      msg.className = "wish-admin-msg";
      msg.textContent = "“" + w.message + "”";
      var meta = document.createElement("span");
      meta.className = "wish-admin-meta";
      meta.textContent = "— " + w.name + " · " + fmtDate(w.created_at);
      body.appendChild(msg);
      body.appendChild(meta);
      var del = document.createElement("button");
      del.className = "wish-admin-del";
      del.textContent = "Xoá";
      del.addEventListener("click", function () {
        if (!confirm("Xoá lời chúc của " + w.name + "?")) return;
        deleteWish(w.id, li, del);
      });
      li.appendChild(body);
      li.appendChild(del);
      wishList.appendChild(li);
    });
  }

  function loadWishes() {
    if (state.previewMode) {
      renderWishes(MOCK_WISHES);
      return;
    }
    // Thêm tham số thời gian để không nhận bản danh sách đang được CDN giữ (cache 15 giây)
    fetch("/api/wishes?t=" + Date.now(), { credentials: "same-origin" })
      .then(function (res) {
        return res.ok ? res.json() : { wishes: [] };
      })
      .then(function (data) {
        renderWishes(data.wishes || []);
      })
      .catch(function () {
        renderWishes([]);
      });
  }

  function deleteWish(id, li, btn) {
    if (state.previewMode) {
      MOCK_WISHES = MOCK_WISHES.filter(function (w) { return w.id !== id; });
      renderWishes(MOCK_WISHES);
      return;
    }
    btn.disabled = true;
    fetch("/api/wishes?id=" + encodeURIComponent(id), { method: "DELETE", credentials: "same-origin" })
      .then(function (res) {
        if (res.status === 401) {
          showLogin();
          return;
        }
        if (!res.ok) throw new Error("delete failed");
        li.remove();
      })
      .catch(function () {
        btn.disabled = false;
        alert("Chưa xoá được, thử lại sau nhé.");
      });
  }

  wishReload.addEventListener("click", loadWishes);

  // ---- Thống kê chi tiết: có ai dùng thiệp không ----
  var statsState = { range: 7, excludeMe: false };
  try {
    statsState.excludeMe = localStorage.getItem("dash-exclude-me") === "1";
  } catch (e) {}
  var excludeBox = document.getElementById("exclude-me");
  var myIpEl = document.getElementById("my-ip");
  excludeBox.checked = statsState.excludeMe;

  var FEATURE_LABELS = {
    share_open: "Mở panel tạo thiệp",
    share_generate_link: "Tạo thiệp",
    share_copy_link: "Copy link thiệp",
    share_native: "Bấm Gửi ngay",
    card_download: "Tải ảnh thiệp",
    card_video: "Tải video thiệp",
    card_share_image: "Gửi ảnh thiệp (điện thoại)",
    card_share_video: "Gửi video thiệp (điện thoại)",
    reply_open: "Bấm Chúc lại",
    secret_open: "Mở lì xì bí mật",
    wishwall_open: "Mở sổ lưu bút",
    lantern_open: "Thả đèn ước nguyện",
    xin_xam_open: "Mở xin xăm",
    xin_xam_draw: "Rút quẻ xăm",
    minigame_open: "Chơi đập lợn",
    banhchung_open: "Gói bánh chưng",
    firework_open: "Xem pháo hoa (nút nổi)",
    firework_open_menu: "Xem pháo hoa (menu Cài đặt)",
    shake_loc: "Lắc hái lộc",
    change_song: "Đổi nhạc",
    playlist_open: "Mở danh sách phát",
    toggle_lite_mode: "Bật/tắt chế độ nhẹ",
  };

  var MOCK_STATS = {
    myIp: "203.0.113.99",
    kpi: { visitors: 42, visits: 96, opens: 18, recipients: 11, cards: 14, replies: 5, secrets: 3, wishes: 7 },
    features: [
      { label: "share_generate_link", count: 14 }, { label: "xin_xam_open", count: 12 }, { label: "shake_loc", count: 9 },
      { label: "reply_open", count: 5 }, { label: "wishwall_open", count: 4 }, { label: "secret_open", count: 3 },
    ],
    devices: [
      { label: "Trong app Zalo", count: 17 }, { label: "iPhone / iPad", count: 10 }, { label: "Trong app Facebook / Messenger", count: 7 },
      { label: "Máy tính Windows", count: 6 }, { label: "Điện thoại Android", count: 2 },
    ],
    sources: [
      { label: "Mở trực tiếp (dán link, app chat)", count: 71 }, { label: "Facebook / Messenger", count: 15 },
      { label: "Chuyển trang trong thiệp", count: 7 }, { label: "Google", count: 3 },
    ],
    recipients: [
      { label: "Linh", count: 4 }, { label: "Mẹ", count: 3 }, { label: "Anh Tuấn", count: 2 }, { label: "Minh", count: 1 },
    ],
    spread: {
      kpi: { cards: 14, opened: 10, opens: 23, fromReceived: 5, senders: 8, openRate: 10 / 14, viral: 5 / 14, avgOpenMinutes: 47, longestChain: 4 },
      top: [
        { id: "a1", from: "Tuấn", to: "Linh", createdAt: "2027-02-05 15:02:11", opens: 6, openers: 4, children: 2 },
        { id: "a2", from: "Linh", to: "Mẹ", createdAt: "2027-02-05 16:40:00", opens: 3, openers: 2, children: 1 },
        { id: "a3", from: "", to: "Anh Tuấn", createdAt: "2027-02-05 17:12:45", opens: 2, openers: 2, children: 0 },
        { id: "a4", from: "Mẹ", to: "Bà Ngoại", createdAt: "2027-02-05 19:20:03", opens: 1, openers: 1, children: 0 },
      ],
      senders: [{ label: "Tuấn", count: 9, cards: 3 }, { label: "Linh", count: 5, cards: 2 }, { label: "Mẹ", count: 1, cards: 1 }],
      chains: [
        [{ from: "Tuấn", to: "Linh" }, { from: "Linh", to: "Mẹ" }, { from: "Mẹ", to: "Bà Ngoại" }, { from: "Bà Ngoại", to: "Dì Hai" }],
        [{ from: "Hùng", to: "Minh" }, { from: "Minh", to: "Lan" }],
      ],
    },
  };

  function statTile(value, labelText, hint) {
    var div = document.createElement("div");
    div.className = "stat-card";
    var v = document.createElement("div");
    v.className = "stat-value";
    v.textContent = Number(value || 0).toLocaleString("vi-VN");
    var l = document.createElement("div");
    l.className = "stat-label";
    l.textContent = labelText;
    div.appendChild(v);
    div.appendChild(l);
    if (hint) div.title = hint;
    return div;
  }

  function renderKpis(k) {
    summaryEl.textContent = "";
    [
      [k.visitors, "Người truy cập", "Số người khác nhau (theo IP)"],
      [k.visits, "Lượt truy cập", "Tính cả người vào lại nhiều lần"],
      [k.opens, "Lượt mở thiệp riêng", "Mở link có tên người nhận"],
      [k.recipients, "Người nhận khác nhau", "Số tên người nhận đã mở thiệp"],
      [k.cards, "Thiệp đã tạo", "Số lần bấm Tạo thiệp"],
      [k.replies, "Lượt Chúc lại", "Người nhận bấm chúc lại người gửi"],
      [k.secrets, "Lượt mở lì xì bí mật", ""],
      [k.wishes, "Lời chúc mới", "Lời chúc để lại trong sổ lưu bút"],
    ].forEach(function (t) {
      summaryEl.appendChild(statTile(t[0], t[1], t[2]));
    });
  }

  // Danh sách xếp hạng: tên · thanh tỉ lệ (một màu) · con số
  function renderList(id, rows, labelMap, emptyText) {
    var ul = document.getElementById(id);
    ul.textContent = "";
    if (!rows || !rows.length) {
      var e = document.createElement("li");
      e.className = "bd-empty";
      e.textContent = emptyText;
      ul.appendChild(e);
      return;
    }
    var max = Math.max.apply(null, rows.map(function (r) { return Number(r.count) || 0; })) || 1;
    rows.forEach(function (r) {
      var li = document.createElement("li");
      var name = document.createElement("span");
      name.className = "bd-name";
      name.textContent = (labelMap && labelMap[r.label]) || r.label;
      var track = document.createElement("span");
      track.className = "bd-track";
      var fill = document.createElement("span");
      fill.className = "bd-fill";
      fill.style.width = Math.max(2, (Number(r.count) / max) * 100) + "%";
      track.appendChild(fill);
      var val = document.createElement("span");
      val.className = "bd-val";
      val.textContent = Number(r.count).toLocaleString("vi-VN");
      li.appendChild(name);
      li.appendChild(track);
      li.appendChild(val);
      ul.appendChild(li);
    });
  }

  // ---- Lan truyền thiệp ----
  var spreadKpis = document.getElementById("spread-kpis");
  var spreadTop = document.getElementById("spread-top-body");
  var spreadChains = document.getElementById("spread-chains");

  function pct(x) {
    return Math.round((Number(x) || 0) * 100) + "%";
  }

  function nameEl(text, cls) {
    var span = document.createElement("span");
    span.className = cls || "";
    if (text) span.textContent = text;
    else {
      span.textContent = "Ẩn danh";
      span.classList.add("spread-anon");
    }
    return span;
  }

  function fmtMinutes(m) {
    if (m == null) return "—";
    if (m < 60) return m + " phút";
    if (m < 1440) return Math.round(m / 60) + " giờ";
    return Math.round(m / 1440) + " ngày";
  }

  function renderSpread(sp) {
    sp = sp || { kpi: {}, top: [], senders: [], chains: [] };
    var k = sp.kpi || {};
    spreadKpis.textContent = "";
    [
      [k.cards, "Thiệp đã tạo", "Mỗi link thiệp có một mã riêng"],
      [pct(k.openRate), "Tỉ lệ được mở", "Phần trăm thiệp có người khác mở ít nhất 1 lần"],
      [k.opens, "Lượt mở thiệp", "Không tính máy người tạo"],
      [k.fromReceived, "Thiệp tạo từ thiệp nhận", "Người nhận mở thiệp rồi tạo thiệp mới gửi tiếp"],
      [(Number(k.viral) || 0).toFixed(2), "Hệ số lan truyền", "Trung bình mỗi thiệp sinh ra bao nhiêu thiệp mới. Trên 1 = lan theo cấp số nhân"],
      [k.longestChain, "Chuỗi dài nhất", "Số đời thiệp nối tiếp nhau"],
      [fmtMinutes(k.avgOpenMinutes), "Mở sau trung bình", "Từ lúc tạo thiệp đến lượt mở đầu tiên"],
    ].forEach(function (t) {
      var tile = statTile(0, t[1], t[2]);
      tile.querySelector(".stat-value").textContent = typeof t[0] === "number" ? t[0].toLocaleString("vi-VN") : String(t[0] == null ? 0 : t[0]);
      spreadKpis.appendChild(tile);
    });

    spreadTop.textContent = "";
    if (!sp.top || !sp.top.length) {
      var tr0 = document.createElement("tr");
      var td0 = document.createElement("td");
      td0.colSpan = 5;
      td0.className = "empty-row";
      td0.textContent = "Chưa có thiệp nào được tạo trong khoảng này.";
      tr0.appendChild(td0);
      spreadTop.appendChild(tr0);
    } else {
      sp.top.forEach(function (c) {
        var tr = document.createElement("tr");
        var tdPair = document.createElement("td");
        var pair = document.createElement("span");
        pair.className = "spread-pair";
        pair.title = (c.from || "Ẩn danh") + " → " + (c.to || "");
        pair.appendChild(nameEl(c.from));
        var arrow = document.createElement("span");
        arrow.className = "spread-arrow";
        arrow.textContent = "→";
        pair.appendChild(arrow);
        pair.appendChild(nameEl(c.to));
        tdPair.appendChild(pair);
        tr.appendChild(tdPair);
        var tdTime = document.createElement("td");
        tdTime.textContent = fmtDate(c.createdAt);
        tr.appendChild(tdTime);
        [c.openers, c.opens, c.children].forEach(function (v) {
          var td = document.createElement("td");
          td.className = "num";
          td.textContent = Number(v || 0).toLocaleString("vi-VN");
          tr.appendChild(td);
        });
        spreadTop.appendChild(tr);
      });
    }

    renderList("spread-senders", sp.senders, null, "Chưa có thiệp nào ghi tên người gửi.");

    spreadChains.textContent = "";
    if (!sp.chains || !sp.chains.length) {
      var e = document.createElement("li");
      e.className = "spread-empty";
      e.textContent = "Chưa có thiệp nào được người nhận gửi tiếp.";
      spreadChains.appendChild(e);
    } else {
      sp.chains.forEach(function (chain) {
        var li = document.createElement("li");
        var row = document.createElement("div");
        row.className = "spread-chain";
        // Chuỗi A→B, B→C, C→D hiện thành A → B → C → D
        var names = [chain[0].from].concat(chain.map(function (c) { return c.to; }));
        names.forEach(function (n, i) {
          if (i) {
            var a = document.createElement("span");
            a.className = "spread-arrow";
            a.textContent = "→";
            row.appendChild(a);
          }
          row.appendChild(nameEl(n, "spread-node"));
        });
        var depth = document.createElement("span");
        depth.className = "spread-depth";
        depth.textContent = chain.length + " đời thiệp";
        row.appendChild(depth);
        li.appendChild(row);
        spreadChains.appendChild(li);
      });
    }
  }

  function renderStats(st) {
    myIpEl.textContent = st.myIp ? "(" + st.myIp + ")" : "";
    renderKpis(st.kpi || {});
    if (window.DashboardChart) window.DashboardChart.render(st.daily || MOCK_SUMMARY.visitsByDay || []);
    renderList("bd-features", st.features, FEATURE_LABELS, "Chưa có ai bấm tính năng nào trong khoảng này.");
    renderList("bd-devices", st.devices, null, "Chưa có lượt truy cập.");
    renderList("bd-sources", st.sources, null, "Chưa có lượt truy cập.");
    renderList("bd-recipients", st.recipients, null, "Chưa có ai mở link thiệp riêng.");
    renderSpread(st.spread);
  }

  function loadStats() {
    if (state.previewMode) {
      var mock = JSON.parse(JSON.stringify(MOCK_STATS));
      mock.daily = MOCK_SUMMARY.visitsByDay;
      renderStats(mock);
      return;
    }
    summaryEl.classList.add("loading");
    fetch("/api/stats?range=" + statsState.range + (statsState.excludeMe ? "&excludeMe=1" : ""), { credentials: "same-origin" })
      .then(function (res) {
        if (res.status === 401) {
          showLogin();
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then(function (st) {
        if (st) renderStats(st);
      })
      .catch(function () {})
      .then(function () {
        summaryEl.classList.remove("loading");
      });
  }

  document.querySelectorAll(".range-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".range-btn").forEach(function (b) {
        b.classList.toggle("active", b === btn);
      });
      statsState.range = parseInt(btn.getAttribute("data-range"), 10);
      loadStats();
    });
  });

  excludeBox.addEventListener("change", function () {
    statsState.excludeMe = excludeBox.checked;
    try {
      localStorage.setItem("dash-exclude-me", excludeBox.checked ? "1" : "0");
    } catch (e) {}
    loadStats();
  });

  // ---- Chọn và xoá log ----
  var selectAll = document.getElementById("select-all");
  var bulkInfo = document.getElementById("bulk-info");
  var delSelectedBtn = document.getElementById("delete-selected");
  var delAllBtn = document.getElementById("delete-all");

  function checkedIds() {
    return Array.prototype.slice
      .call(tableBody.querySelectorAll(".row-check:checked"))
      .map(function (c) { return parseInt(c.value, 10); });
  }

  function updateBulk() {
    var boxes = tableBody.querySelectorAll(".row-check");
    var n = checkedIds().length;
    bulkInfo.textContent = n ? "Đã chọn " + n + " dòng" : "Chưa chọn dòng nào";
    delSelectedBtn.disabled = !n;
    delSelectedBtn.textContent = n ? "Xoá " + n + " dòng đã chọn" : "Xoá đã chọn";
    selectAll.checked = boxes.length > 0 && n === boxes.length;
    selectAll.indeterminate = n > 0 && n < boxes.length;
    delAllBtn.textContent = state.type ? "Xoá tất cả log “" + (TYPE_LABELS[state.type] || state.type) + "”" : "Xoá tất cả log";
  }

  tableBody.addEventListener("change", function (e) {
    if (e.target.classList.contains("row-check")) {
      e.target.closest("tr").classList.toggle("row-selected", e.target.checked);
      updateBulk();
    }
  });

  selectAll.addEventListener("change", function () {
    tableBody.querySelectorAll(".row-check").forEach(function (c) {
      c.checked = selectAll.checked;
      c.closest("tr").classList.toggle("row-selected", c.checked);
    });
    updateBulk();
  });

  function sendDelete(body) {
    return fetch("/api/logs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    }).then(function (res) {
      if (res.status === 401) {
        showLogin();
        throw new Error("Phiên đăng nhập đã hết, đăng nhập lại nhé.");
      }
      return res.json().then(function (json) {
        if (!res.ok) throw new Error(json.error || "Chưa xoá được");
        return json;
      });
    });
  }

  function afterDelete(deleted) {
    alert("Đã xoá " + deleted + " dòng log.");
    loadLogs();
  }

  delSelectedBtn.addEventListener("click", function () {
    var ids = checkedIds();
    if (!ids.length) return;
    if (!confirm("Xoá " + ids.length + " dòng log đã chọn? Không khôi phục lại được.")) return;
    if (state.previewMode) {
      MOCK_ROWS = MOCK_ROWS.filter(function (r) { return ids.indexOf(r.id) === -1; });
      afterDelete(ids.length);
      return;
    }
    delSelectedBtn.disabled = true;
    sendDelete({ ids: ids })
      .then(function (json) { afterDelete(json.deleted); })
      .catch(function (err) { alert(err.message); updateBulk(); });
  });

  delAllBtn.addEventListener("click", function () {
    var scope = state.type ? "toàn bộ log loại “" + (TYPE_LABELS[state.type] || state.type) + "”" : "TOÀN BỘ log";
    var typed = prompt("Bạn sắp xoá " + scope + ". Không khôi phục lại được.\nGõ XOA để xác nhận:");
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== "XOA") {
      alert("Chưa xoá: bạn chưa gõ đúng chữ XOA.");
      return;
    }
    if (state.previewMode) {
      var before = MOCK_ROWS.length;
      MOCK_ROWS = state.type ? MOCK_ROWS.filter(function (r) { return r.type !== state.type; }) : [];
      afterDelete(before - MOCK_ROWS.length);
      return;
    }
    delAllBtn.disabled = true;
    sendDelete({ all: true, confirm: "XOA", type: state.type || undefined })
      .then(function (json) { state.page = 1; afterDelete(json.deleted); })
      .catch(function (err) { alert(err.message); })
      .then(function () { delAllBtn.disabled = false; });
  });

  // ---- Xuất CSV theo bộ lọc đang chọn ----
  function csvCell(v) {
    var text = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  document.getElementById("export-csv").addEventListener("click", function () {
    if (!state.previewMode) {
      // Trình duyệt tự gửi cookie đăng nhập; server trả file đính kèm
      window.location.href = "/api/logs?format=csv" + (state.type ? "&type=" + encodeURIComponent(state.type) : "");
      return;
    }
    var cols = ["id", "created_at", "type", "event", "name", "path", "ip", "user_agent"];
    var rows = state.type ? MOCK_ROWS.filter(function (r) { return r.type === state.type; }) : MOCK_ROWS;
    var csv = "\uFEFF" + [cols.join(",")].concat(rows.map(function (r) {
      return cols.map(function (c) { return csvCell(r[c]); }).join(",");
    })).join("\r\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "logs-mau.csv";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });

  function renderMockPage() {
    var rows = state.type ? MOCK_ROWS.filter(function (r) { return r.type === state.type; }) : MOCK_ROWS;
    loadStats();
    renderRows(rows);
    state.totalPages = 1;
    pageInfo.textContent = "Trang 1 / 1 (" + rows.length + " dòng mẫu)";
    prevBtn.disabled = true;
    nextBtn.disabled = true;
  }

  function enterPreviewMode() {
    state.previewMode = true;
    state.type = "";
    state.page = 1;
    filterButtons.forEach(function (b) {
      b.classList.toggle("active", !b.getAttribute("data-type"));
    });
    previewBadge.classList.remove("hidden");
    showDashboard();
    renderMockPage();
    loadWishes();
  }

  function exitPreviewMode() {
    state.previewMode = false;
    previewBadge.classList.add("hidden");
  }

  function loadLogs() {
    if (state.previewMode) {
      renderMockPage();
      return;
    }
    var url =
      "/api/logs?page=" + state.page + "&pageSize=" + state.pageSize + (state.type ? "&type=" + encodeURIComponent(state.type) : "");
    fetch(url, { credentials: "same-origin" })
      .then(function (res) {
        if (res.status === 401) {
          showLogin();
          return null;
        }
        return res.json();
      })
      .then(function (data) {
        if (!data) return;
        var firstLoad = dashboardView.classList.contains("hidden");
        showDashboard();
        if (firstLoad) loadWishes();
        if (firstLoad) loadStats();
        renderRows(data.rows);
        state.totalPages = Math.max(1, Math.ceil(data.total / state.pageSize));
        pageInfo.textContent = "Trang " + state.page + " / " + state.totalPages + " (" + data.total + " dòng)";
        prevBtn.disabled = state.page <= 1;
        nextBtn.disabled = state.page >= state.totalPages;
      })
      .catch(function () {
        showLogin();
      });
  }

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    loginError.classList.add("hidden");
    var username = document.getElementById("login-username").value;
    var password = document.getElementById("login-password").value;

    // Mật khẩu "0" -> xem giao diện với dữ liệu mẫu, hoàn toàn phía client,
    // không gọi API -> chạy được trên mọi server tĩnh (Live Server, v.v).
    if (password === "0") {
      enterPreviewMode();
      return;
    }

    fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username, password: password }),
      credentials: "same-origin",
    })
      .then(function (res) {
        if (res.status === 401) {
          throw new Error("Sai tài khoản hoặc mật khẩu.");
        }
        if (res.status === 500) {
          throw new Error("Server chưa cấu hình đăng nhập (thiếu DASHBOARD_USER/DASHBOARD_PASS trên môi trường này).");
        }
        if (!res.ok) {
          throw new Error("Không gọi được /api/auth/login (HTTP " + res.status + "). Trang này có đang chạy qua backend thật (Vercel/vercel dev) không?");
        }
        return res.json();
      })
      .then(function () {
        state.page = 1;
        loadLogs();
      })
      .catch(function (err) {
        loginError.textContent = err.message || "Không đăng nhập được, thử lại sau.";
        loginError.classList.remove("hidden");
      });
  });

  logoutBtn.addEventListener("click", function () {
    if (state.previewMode) {
      exitPreviewMode();
      showLogin();
      return;
    }
    fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).then(function () {
      showLogin();
    });
  });

  filterButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      filterButtons.forEach(function (b) {
        b.classList.remove("active");
      });
      btn.classList.add("active");
      state.type = btn.getAttribute("data-type") || "";
      state.page = 1;
      loadLogs();
    });
  });

  prevBtn.addEventListener("click", function () {
    if (state.page > 1) {
      state.page--;
      loadLogs();
    }
  });
  nextBtn.addEventListener("click", function () {
    if (state.page < state.totalPages) {
      state.page++;
      loadLogs();
    }
  });

  loadLogs();
});
