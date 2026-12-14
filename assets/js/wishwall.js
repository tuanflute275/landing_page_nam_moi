/**
 * wishwall.js — Sổ lưu bút: khách để lại lời chúc (lưu qua /api/wishes),
 * hiện danh sách trong panel và chạy lần lượt từng lời chúc ở dải nhỏ đầu trang.
 * Mọi nội dung người dùng đều được gán bằng textContent.
 */
(function () {
  "use strict";

  var wishes = [];

  function ServerError(message) {
    this.message = message;
  }

  function fetchWishes() {
    return fetch("/api/wishes")
      .then(function (r) {
        return r.ok ? r.json() : { wishes: [] };
      })
      .then(function (json) {
        wishes = Array.isArray(json.wishes) ? json.wishes : [];
        return wishes;
      })
      .catch(function () {
        return wishes;
      });
  }

  function renderList(listEl) {
    listEl.textContent = "";
    if (!wishes.length) {
      var empty = document.createElement("li");
      empty.className = "wish-empty";
      empty.textContent = "Chưa có lời chúc nào — bạn là người đầu tiên nhé!";
      listEl.appendChild(empty);
      return;
    }
    wishes.forEach(function (w) {
      var li = document.createElement("li");
      var msg = document.createElement("p");
      msg.className = "wish-msg";
      msg.textContent = "“" + w.message + "”";
      var who = document.createElement("span");
      who.className = "wish-who";
      who.textContent = "— " + w.name;
      li.appendChild(msg);
      li.appendChild(who);
      listEl.appendChild(li);
    });
  }

  // Dải lời chúc chạy lần lượt ngay dưới hoành phi
  function startTicker() {
    if (!wishes.length) return;
    var el = document.createElement("div");
    el.id = "wish-ticker";
    document.body.appendChild(el);
    var i = 0;
    function show() {
      var w = wishes[i++ % wishes.length];
      el.classList.remove("wt-show");
      setTimeout(function () {
        el.textContent = "💬 “" + w.message + "” — " + w.name;
        el.classList.add("wt-show");
      }, 400);
    }
    show();
    setInterval(show, 6000);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var openBtn = document.getElementById("open-wish-wall");
    var overlay = document.getElementById("wishwall-overlay");
    if (!openBtn || !overlay) return;
    var closeBtn = document.getElementById("wishwall-close");
    var nameEl = document.getElementById("wishwall-name");
    var msgEl = document.getElementById("wishwall-msg");
    var sendBtn = document.getElementById("wishwall-send");
    var statusEl = document.getElementById("wishwall-status");
    var listEl = document.getElementById("wishwall-list");

    var preset = (new URLSearchParams(location.search).get("to") || "").trim().slice(0, 30);

    function close() {
      overlay.classList.add("hidden");
    }

    openBtn.addEventListener("click", function () {
      var menu = document.getElementById("setting-menu");
      if (menu) menu.classList.remove("active");
      overlay.classList.remove("hidden");
      // Mỗi lần mở là một lượt mới; link có tên người nhận thì điền sẵn tên đó
      nameEl.value = preset;
      msgEl.value = "";
      statusEl.textContent = "";
      setTimeout(function () {
        (preset ? msgEl : nameEl).focus();
      }, 150);
      renderList(listEl);
      fetchWishes().then(function () {
        renderList(listEl);
      });
    });
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });

    sendBtn.addEventListener("click", function () {
      var name = nameEl.value.trim();
      var message = msgEl.value.trim();
      if (!name || !message) {
        statusEl.textContent = "Nhập tên và lời chúc nhé.";
        return;
      }
      sendBtn.disabled = true;
      statusEl.textContent = "Đang gửi...";
      fetch("/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name, message: message }),
      })
        .then(function (r) {
          // Chạy local (không có API Vercel) thì server trả 404 rỗng, không phải JSON
          return r.text().then(function (text) {
            var json = null;
            try {
              json = JSON.parse(text);
            } catch (e) {}
            if (!json) throw new ServerError("");
            if (!r.ok) throw new ServerError(json.error || "");
            return json;
          });
        })
        .then(function () {
          msgEl.value = "";
          statusEl.textContent = "Cảm ơn bạn! Lời chúc đã được ghi vào sổ.";
          wishes.unshift({ name: name, message: message });
          renderList(listEl);
          if (window.SFX) window.SFX.play("success");
        })
        .catch(function (err) {
          // Chỉ hiện lời nhắn do server trả về; lỗi mạng/kỹ thuật thì hiện câu chung
          statusEl.textContent =
            err instanceof ServerError && err.message ? err.message : "Chưa kết nối được máy chủ, thử lại sau nhé.";
        })
        .then(function () {
          sendBtn.disabled = false;
        });
    });

    fetchWishes().then(startTicker);
  });
})();
