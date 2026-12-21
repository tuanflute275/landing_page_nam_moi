/**
 * share.js — Panel "Tạo thiệp chúc Tết", 2 bước:
 * 1. Nhập tên người nhận (+ tên mình, ảnh tuỳ chọn) → bấm "Tạo thiệp".
 * 2. Link, mã QR và thiệp ảnh được tạo cùng lúc từ cùng một tên → "Gửi ngay" / copy / tải.
 * Sửa thông tin sau khi đã tạo thì ẩn kết quả cũ để không gửi nhầm bản lệch tên.
 */
document.addEventListener("DOMContentLoaded", function () {
  "use strict";

  var overlay = document.getElementById("share-overlay");
  if (!overlay) return;

  var openBtn = document.getElementById("open-share-panel");
  var closeBtn = document.getElementById("share-close");
  var nameInput = document.getElementById("share-name-input");
  var fromInput = document.getElementById("share-from-input");
  var relSelect = document.getElementById("share-rel-select");
  var msgInput = document.getElementById("share-msg-input");
  var relChips = Array.prototype.slice.call(overlay.querySelectorAll(".rel-chip"));

  // Hàng nút chọn người nhận thay cho <select> (danh sách xổ xuống của hệ điều hành không đổi kiểu được)
  function setRel(value) {
    relSelect.value = value;
    relChips.forEach(function (c) {
      var on = c.getAttribute("data-rel") === value;
      c.classList.toggle("active", on);
      c.setAttribute("aria-checked", on ? "true" : "false");
    });
  }
  relChips.forEach(function (c) {
    c.addEventListener("click", function () {
      if (relSelect.value === c.getAttribute("data-rel")) return;
      setRel(c.getAttribute("data-rel"));
      relSelect.dispatchEvent(new Event("change"));
    });
  });
  var genBtn = document.getElementById("share-gen-btn");
  var staleHint = document.getElementById("share-stale-hint");
  var resultEl = document.getElementById("share-result");
  var resultName = document.getElementById("share-result-name");
  var linkText = document.getElementById("share-link-text");
  var copyBtn = document.getElementById("share-copy-btn");
  var sendBtn = document.getElementById("share-native-btn");
  var previewBtn = document.getElementById("share-preview-btn");
  var qrBtn = document.getElementById("share-qr-download-btn");
  var copyToast = document.getElementById("share-copy-toast");
  var qrContainer = document.getElementById("share-qrcode");
  var avatarDetails = overlay.querySelector(".share-avatar-details");

  var GEN_LABEL = genBtn.innerHTML;
  var current = null; // { name, link } của lần tạo gần nhất

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---- Thông báo nhỏ trong panel ---- */
  var DEFAULT_TOAST_HTML = copyToast.innerHTML;
  var toastTimer = null;

  function showToast(html, variant, duration) {
    clearTimeout(toastTimer);
    copyToast.innerHTML = html;
    copyToast.classList.toggle("toast-warning", variant === "warning");
    copyToast.classList.remove("hidden");
    toastTimer = setTimeout(resetToast, duration || 2500);
  }

  function resetToast() {
    clearTimeout(toastTimer);
    copyToast.classList.add("hidden");
    copyToast.classList.remove("toast-warning");
    copyToast.innerHTML = DEFAULT_TOAST_HTML;
  }

  /* ---- Mã thiệp: mỗi thiệp một mã c=…, kèm mã thiệp mình vừa nhận (nếu có) làm thiệp cha ---- */
  var CARD_RE = /^[a-f0-9]{10}$/;
  var receivedCard = new URLSearchParams(location.search).get("c");
  if (!CARD_RE.test(receivedCard || "")) receivedCard = null;
  var cardIds = {}; // cùng nội dung → giữ nguyên mã khi bấm "Tạo lại thiệp"

  function newCardId() {
    var bytes = new Uint8Array(5);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    return Array.prototype.map
      .call(bytes, function (b) {
        return ("0" + b.toString(16)).slice(-2);
      })
      .join("");
  }

  function cardIdFor(name, avatarId) {
    var key = [name, fromInput.value.trim(), relSelect.value, msgInput.value.trim(), avatarId || ""].join("\u0001");
    if (!cardIds[key]) {
      cardIds[key] = newCardId();
      if (window.trackCard) {
        window.trackCard({
          id: cardIds[key],
          parent: receivedCard,
          to: name,
          from: fromInput.value.trim(),
          rel: relSelect.value,
        });
      }
    }
    return cardIds[key];
  }

  /* ---- Link ---- */
  // Link dạng /thiep?... để Zalo / Messenger hiện ảnh xem trước có tên người nhận (api/thiep.js).
  // Chỉ dùng khi trang nằm ở gốc tên miền (Vercel, npm run dev). Mở qua server tĩnh trong thư mục
  // con (Live Server: /landing_page_nam_moi/index.html) thì không có /thiep → dùng link kiểu cũ ?to=.
  var AT_ROOT = /^\/(index\.html|thiep)?$/.test(location.pathname);
  function buildLink(name, avatarId) {
    var base = AT_ROOT ? location.origin + "/thiep" : location.origin + location.pathname;
    var link = base + "?to=" + encodeURIComponent(name);
    var from = fromInput.value.trim();
    if (from) link += "&from=" + encodeURIComponent(from);
    if (relSelect.value && relSelect.value !== "friend") link += "&rel=" + encodeURIComponent(relSelect.value);
    var msg = msgInput.value.trim();
    if (msg) link += "&msg=" + encodeURIComponent(msg.slice(0, 150));
    if (avatarId) link += "&avatar=" + encodeURIComponent(avatarId);
    link += "&c=" + cardIdFor(name, avatarId);
    return link;
  }

  function uploadAvatar(dataUrl) {
    return fetch("/api/avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: dataUrl }),
    })
      .then(function (res) {
        if (res.status === 429) {
          return res.json().then(
            function (j) {
              var err = new Error("rate limited");
              err.userMessage = j && j.error;
              throw err;
            },
            function () {
              throw new Error("rate limited");
            }
          );
        }
        if (!res.ok) throw new Error("upload failed");
        return res.json();
      })
      .then(function (json) {
        return json.id;
      });
  }

  /* ---- Mở / đóng panel ---- */
  function openPanel(prefill) {
    overlay.classList.remove("hidden");
    // Mỗi lần mở là một lượt mới; "Chúc lại" truyền sẵn tên người nhận / người gửi
    nameInput.value = (prefill && prefill.to) || "";
    fromInput.value = (prefill && prefill.from) || "";
    setRel("friend");
    msgInput.value = "";
    if (avatarDetails) avatarDetails.open = false;
    if (window.AvatarCrop) window.AvatarCrop.reset();
    hideResult();
    staleHint.classList.add("hidden");
    staleHint.style.display = "none";
    genBtn.innerHTML = GEN_LABEL;
    document.getElementById("share-panel").scrollTop = 0;
    setTimeout(function () {
      nameInput.focus();
    }, 150);
  }

  function closePanel() {
    overlay.classList.add("hidden");
    resetToast();
  }

  window.openSharePanel = openPanel;

  if (openBtn) {
    openBtn.addEventListener("click", function () {
      var menu = document.getElementById("setting-menu");
      if (menu) menu.classList.remove("active");
      openPanel();
    });
  }
  closeBtn.addEventListener("click", closePanel);
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) closePanel();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !overlay.classList.contains("hidden")) closePanel();
  });

  /* ---- Bước 2: kết quả ---- */
  // Bước 2 luôn hiện; khi chưa có thiệp thì ở trạng thái chờ, các nút bị khoá
  var resultButtons = Array.prototype.slice.call(resultEl.querySelectorAll("button"));
  var previewEl = document.getElementById("card-preview");
  var PLACEHOLDER_HTML = previewEl.innerHTML;
  var LINK_PLACEHOLDER = "Link thiệp sẽ hiện ở đây";

  function setReady(ready) {
    resultEl.classList.toggle("is-empty", !ready);
    resultButtons.forEach(function (b) {
      b.disabled = !ready;
    });
  }

  function hideResult() {
    current = null;
    resultName.textContent = "";
    linkText.textContent = LINK_PLACEHOLDER;
    previewEl.innerHTML = PLACEHOLDER_HTML;
    qrContainer.textContent = "";
    setReady(false);
    resetToast();
  }

  hideResult();

  function renderQr(link) {
    qrContainer.textContent = "";
    if (typeof QRCode === "undefined") return;
    try {
      new QRCode(qrContainer, {
        text: link,
        width: 512,
        height: 512,
        colorDark: "#3a0c0c",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H,
      });
    } catch (err) {
      console.error("Lỗi sinh mã QR: ", err);
    }
  }

  function showResult(name, avatarId) {
    var link = buildLink(name, avatarId);
    current = { name: name, link: link };
    resultName.textContent = name;
    linkText.textContent = link;
    qrContainer.textContent = ""; // mã QR cỡ lớn chỉ tạo khi bấm "Tải mã QR"
    if (window.CardGen) window.CardGen.render(name, link, { rel: relSelect.value });
    staleHint.classList.add("hidden");
    staleHint.style.display = "none";
    genBtn.innerHTML = '<i class="fa-solid fa-rotate"></i> Tạo lại thiệp';
    setReady(true);
    resetToast();
    // Tự cuộn mượt trong panel xuống đầu bước 2 (khung thiệp có kích thước cố định nên không bị nhảy)
    var panel = document.getElementById("share-panel");
    var top = resultEl.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop - 12;
    panel.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  // Đổi thông tin sau khi đã tạo → ẩn kết quả cũ, nhắc tạo lại
  function markStale() {
    if (!current) return;
    hideResult();
    staleHint.classList.remove("hidden");
    staleHint.style.display = "";
  }
  nameInput.addEventListener("input", markStale);
  fromInput.addEventListener("input", markStale);
  relSelect.addEventListener("change", markStale);
  msgInput.addEventListener("input", markStale);
  var fileInput = document.getElementById("avatar-file-input");
  var removeBtn = document.getElementById("avatar-remove-btn");
  if (fileInput) fileInput.addEventListener("change", markStale);
  if (removeBtn) removeBtn.addEventListener("click", markStale);

  /* ---- Bước 1: Tạo thiệp ---- */
  genBtn.addEventListener("click", function () {
    var name = nameInput.value.trim();
    if (!name) {
      nameInput.classList.add("share-input-error");
      nameInput.placeholder = "⚠️ Hãy nhập tên người nhận!";
      nameInput.focus();
      setTimeout(function () {
        nameInput.classList.remove("share-input-error");
        nameInput.placeholder = "Ví dụ: Minh, Linh, Anh Tuấn...";
      }, 2000);
      return;
    }

    if (!window.AvatarCrop || !window.AvatarCrop.hasAvatar()) {
      showResult(name);
      return;
    }

    genBtn.disabled = true;
    genBtn.textContent = "Đang tải ảnh...";
    uploadAvatar(window.AvatarCrop.getCroppedDataUrl())
      .then(function (avatarId) {
        showResult(name, avatarId);
      })
      .catch(function (err) {
        showResult(name);
        var why = err && err.userMessage ? escapeHtml(err.userMessage) + " — " : "Không tải được ảnh, ";
        showToast(
          '<i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>' + why + "đã tạo thiệp không kèm ảnh.",
          "warning",
          3500
        );
      })
      .then(function () {
        genBtn.disabled = false;
      });
  });

  nameInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") genBtn.click();
  });
  fromInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") genBtn.click();
  });

  /* ---- Copy link ---- */
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {}
    document.body.removeChild(ta);
    return ok;
  }

  function copyLink() {
    var link = current && current.link;
    if (!link) return Promise.resolve(false);
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(link).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(link);
        }
      );
    }
    return Promise.resolve(legacyCopy(link));
  }

  copyBtn.addEventListener("click", function () {
    copyLink().then(function (ok) {
      if (ok) showToast(DEFAULT_TOAST_HTML);
    });
  });

  /* ---- Gửi ngay: điện thoại mở bảng chia sẻ, máy tính thì copy link ---- */
  sendBtn.addEventListener("click", function () {
    if (!current) return;
    var year = window.__tetYear || "";
    if (navigator.share) {
      navigator
        .share({
          title: "🎉 Thiệp Tết " + year + " gửi " + current.name,
          text: "Mình gửi tặng bạn thiệp chúc Tết " + year + " nè! 🧧🎆",
          url: current.link,
        })
        .catch(function () {});
      return;
    }
    copyLink().then(function (ok) {
      if (ok) {
        showToast(
          '<i class="fa-solid fa-circle-check" style="margin-right: 5px;"></i>Đã copy link — dán vào Zalo / Messenger để gửi nhé!',
          null,
          3500
        );
      }
    });
  });

  /* ---- Xem trước ---- */
  previewBtn.addEventListener("click", function () {
    if (current) window.open(current.link, "_blank");
  });

  /* ---- Tải mã QR ---- */
  qrBtn.addEventListener("click", function () {
    if (!current) return;
    if (!qrContainer.firstChild) renderQr(current.link);
    var canvas = qrContainer.querySelector("canvas");
    var img = qrContainer.querySelector("img");
    var dataUrl = canvas
      ? canvas.toDataURL("image/png")
      : img && img.src.indexOf("data:image") === 0
      ? img.src
      : "";
    if (!dataUrl) {
      showToast("Chưa tạo được mã QR, thử lại nhé!", "warning");
      return;
    }
    var a = document.createElement("a");
    a.href = dataUrl;
    a.download = "ma-qr-thiep-tet-" + current.name.replace(/\s+/g, "-") + ".png";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  });
});
