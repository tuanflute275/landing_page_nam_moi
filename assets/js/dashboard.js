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

  function showLogin() {
    loginView.classList.remove("hidden");
    dashboardView.classList.add("hidden");
  }

  function showDashboard() {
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

  function statCard(value, label) {
    return '<div class="stat-card"><div class="stat-value">' + escapeHtml(value) + '</div><div class="stat-label">' + escapeHtml(label) + "</div></div>";
  }

  function renderSummary(summary) {
    var counts = {};
    (summary.byType || []).forEach(function (row) {
      counts[row.type] = row.count;
    });
    var ev = {};
    (summary.byEvent || []).forEach(function (row) {
      ev[row.event] = row.count;
    });
    var extra =
      statCard(ev.share_generate_link || 0, "Thiệp đã tạo") +
      statCard(ev.reply_open || 0, "Lượt bấm Chúc lại") +
      statCard(ev.secret_open || 0, "Lượt mở lì xì bí mật") +
      statCard(summary.wishCount || 0, "Lời chúc trong sổ");
    summaryEl.innerHTML =
      '<div class="stat-card"><div class="stat-value">' +
      (counts.visit || 0) +
      '</div><div class="stat-label">Lượt truy cập</div></div>' +
      '<div class="stat-card"><div class="stat-value">' +
      (counts.personalize_open || 0) +
      '</div><div class="stat-label">Mở link cá nhân hoá</div></div>' +
      '<div class="stat-card"><div class="stat-value">' +
      (counts.interaction || 0) +
      '</div><div class="stat-label">Tương tác tính năng</div></div>' +
      '<div class="stat-card"><div class="stat-value">' +
      (summary.uniquePersonalizedNames || 0) +
      '</div><div class="stat-label">Người nhận riêng biệt</div></div>' +
      extra;
  }

  function renderRows(rows) {
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="7" class="empty-row">Chưa có dữ liệu</td></tr>';
      return;
    }
    tableBody.innerHTML = rows
      .map(function (r) {
        return (
          "<tr>" +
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

  function renderMockPage() {
    var rows = state.type ? MOCK_ROWS.filter(function (r) { return r.type === state.type; }) : MOCK_ROWS;
    renderSummary(MOCK_SUMMARY);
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
        renderSummary(data.summary);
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
