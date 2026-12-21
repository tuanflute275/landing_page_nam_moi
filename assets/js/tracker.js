/**
 * tracker.js — Ghi log lượt truy cập, link cá nhân hoá (?to=Tên) và tương
 * tác tính năng, gửi về /api/log (Turso). Không chặn/không throw nếu API
 * lỗi hoặc offline — chỉ là beacon, không ảnh hưởng tới trải nghiệm chính.
 */
(function () {
  "use strict";

  // Trình duyệt tự động (chụp ảnh deploy, bot quét web, công cụ test) thì không ghi log
  var ua = navigator.userAgent || "";
  if (navigator.webdriver || /headless|bot\b|bot\/|crawl|spider|lighthouse|pagespeed|prerender|vercel/i.test(ua)) return;

  function post(type, extra) {
    var payload = Object.assign(
      { type: type, path: location.pathname, referrer: document.referrer },
      extra || {}
    );
    try {
      fetch("/api/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(function () {});
    } catch (e) {}
  }

  post("visit");

  var params = new URLSearchParams(location.search);
  var to = params.get("to");
  var card = params.get("c");
  if (to) {
    var open = { name: to.slice(0, 60) };
    if (card && /^[a-f0-9]{10}$/.test(card)) open.card = card;
    post("personalize_open", open);
  }

  // Ghi thiệp vừa tạo (mã thiệp, thiệp cha, tên) để dashboard dựng chuỗi lan truyền
  window.trackCard = function (info) {
    post("card", {
      card: info.id,
      parent: info.parent || null,
      to: info.to || null,
      from: info.from || null,
      rel: info.rel || null,
    });
  };

  var EVENT_MAP = {
    "xin-xam-btn": "xin_xam_open",
    "xin-xam-again": "xin_xam_draw",
    "change-song": "change_song",
    "open-share-panel": "share_open",
    "share-gen-btn": "share_generate_link",
    "share-copy-btn": "share_copy_link",
    "share-native-btn": "share_native",
    "toggle-lite": "toggle_lite_mode",
    "reply-btn": "reply_open",
    "secret-lixi-btn": "secret_open",
    "card-download-btn": "card_download",
    "card-video-btn": "card_video",
    "card-share-img-btn": "card_share_image",
    "card-share-video-btn": "card_share_video",
    "open-wish-wall": "wishwall_open",
    "open-sky-lantern": "lantern_open",
    "minigame-btn": "minigame_open",
    "banhchung-btn": "banhchung_open",
    "firework-fab": "firework_open",
    "open-firework-menu": "firework_open_menu",
    "open-playlist-panel": "playlist_open",
  };

  // Cho các tính năng không có nút bấm (ví dụ lắc điện thoại) tự ghi sự kiện
  window.trackEvent = function (event) {
    post("interaction", { event: String(event).slice(0, 80) });
  };
  var SELECTOR = Object.keys(EVENT_MAP)
    .map(function (id) {
      return "#" + id;
    })
    .join(",");

  document.addEventListener(
    "click",
    function (e) {
      var el = e.target.closest(SELECTOR);
      if (el) post("interaction", { event: EVENT_MAP[el.id] });
    },
    true
  );
})();
