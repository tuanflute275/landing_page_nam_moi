/**
 * now-playing.js — Mini player: pill nổi nhỏ góc dưới trái, click mở panel điều khiển.
 * Tính năng: play/pause, prev/next, seek, loop (1 bài / tất cả), shuffle, volume, hiển thị thời gian.
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var audioEl = document.getElementById("audioEl");
    if (!audioEl) return;

    var loopMode = "all"; // "all" | "one" | "off"
    var shuffleOn = false;

    // Pill nổi (trạng thái thu gọn)
    var pill = document.createElement("div");
    pill.id = "np-pill";
    pill.innerHTML =
      '<div class="np-pill-eq"><span></span><span></span><span></span></div>' +
      '<span class="np-pill-title" id="np-pill-title">Đang phát nhạc</span>' +
      '<div class="np-pill-progress"><div class="np-pill-bar" id="np-pill-bar"></div></div>';
    document.body.appendChild(pill);

    // Panel mở rộng
    var panel = document.createElement("div");
    panel.id = "np-panel";
    panel.className = "hidden";
    panel.innerHTML =
      '<div class="np-panel-backdrop" id="np-backdrop"></div>' +
      '<div class="np-panel-card">' +
        '<button type="button" id="np-close" class="np-panel-close"><i class="fa-solid fa-xmark"></i></button>' +
        '<div class="np-panel-art">🎵</div>' +
        '<div class="np-panel-label">ĐANG PHÁT</div>' +
        '<div class="np-panel-title" id="np-panel-title">—</div>' +
        '<div class="np-panel-seek-wrap" id="np-seek-wrap">' +
          '<div class="np-panel-seek-bar" id="np-seek-bar"></div>' +
        '</div>' +
        '<div class="np-panel-time">' +
          '<span id="np-time-current">0:00</span>' +
          '<span id="np-time-total">0:00</span>' +
        '</div>' +
        '<div class="np-panel-controls">' +
          '<button type="button" id="np-prev" title="Bài trước"><i class="fa-solid fa-backward-step"></i></button>' +
          '<button type="button" id="np-play" title="Phát / Tạm dừng"><i class="fa-solid fa-play"></i></button>' +
          '<button type="button" id="np-next" title="Bài tiếp"><i class="fa-solid fa-forward-step"></i></button>' +
        '</div>' +
        '<div class="np-panel-extras">' +
          '<button type="button" id="np-shuffle" title="Phát ngẫu nhiên"><i class="fa-solid fa-shuffle"></i></button>' +
          '<button type="button" id="np-loop" class="np-active" title="Lặp tất cả"><i class="fa-solid fa-repeat"></i></button>' +
        '</div>' +
        '<div class="np-volume-wrap">' +
          '<button type="button" id="np-vol-icon" title="Tắt/bật tiếng"><i class="fa-solid fa-volume-high"></i></button>' +
          '<input type="range" class="np-volume-slider" id="np-volume" min="0" max="100" value="100">' +
          '<span class="np-volume-pct" id="np-vol-pct">100%</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(panel);

    var pillTitle = document.getElementById("np-pill-title");
    var pillBar = document.getElementById("np-pill-bar");
    var panelTitle = document.getElementById("np-panel-title");
    var seekBar = document.getElementById("np-seek-bar");
    var seekWrap = document.getElementById("np-seek-wrap");
    var playBtn = document.getElementById("np-play");
    var prevBtn = document.getElementById("np-prev");
    var nextBtn = document.getElementById("np-next");
    var closeBtn = document.getElementById("np-close");
    var timeCurrent = document.getElementById("np-time-current");
    var timeTotal = document.getElementById("np-time-total");
    var shuffleBtn = document.getElementById("np-shuffle");
    var loopBtn = document.getElementById("np-loop");
    var volSlider = document.getElementById("np-volume");
    var volIcon = document.getElementById("np-vol-icon");
    var volPct = document.getElementById("np-vol-pct");

    var savedVol = 1;

    function formatTime(s) {
      if (!s || !isFinite(s)) return "0:00";
      var m = Math.floor(s / 60);
      var sec = Math.floor(s % 60);
      return m + ":" + (sec < 10 ? "0" : "") + sec;
    }

    function getSongTitle(src) {
      if (!src) return "Đang phát nhạc";
      for (var i = 0; i < AUDIO_PLAYLIST.length; i++) {
        if (src.indexOf(AUDIO_PLAYLIST[i].file) !== -1) return AUDIO_PLAYLIST[i].title;
      }
      return "Đang phát nhạc...";
    }

    function updateTitle() {
      var t = getSongTitle(audioEl.src);
      pillTitle.textContent = t;
      panelTitle.textContent = t;
    }

    function updatePlayIcon() {
      playBtn.innerHTML = audioEl.paused
        ? '<i class="fa-solid fa-play"></i>'
        : '<i class="fa-solid fa-pause"></i>';
      pill.classList.toggle("np-pill-paused", audioEl.paused);
    }

    function updateProgress() {
      if (audioEl.duration && isFinite(audioEl.duration)) {
        var pct = (audioEl.currentTime / audioEl.duration) * 100;
        pillBar.style.width = pct + "%";
        seekBar.style.width = pct + "%";
        timeCurrent.textContent = formatTime(audioEl.currentTime);
        timeTotal.textContent = formatTime(audioEl.duration);
      }
    }

    function updateVolIcon() {
      var v = audioEl.volume;
      var muted = audioEl.muted;
      var icon = "fa-volume-high";
      if (muted || v === 0) icon = "fa-volume-xmark";
      else if (v < 0.35) icon = "fa-volume-off";
      else if (v < 0.7) icon = "fa-volume-low";
      volIcon.innerHTML = '<i class="fa-solid ' + icon + '"></i>';
      volPct.textContent = Math.round((muted ? 0 : v) * 100) + "%";
      volSlider.value = muted ? 0 : Math.round(v * 100);
    }

    function updateLoopBtn() {
      loopBtn.classList.toggle("np-active", loopMode !== "off");
      if (loopMode === "one") {
        loopBtn.innerHTML = '<i class="fa-solid fa-repeat"></i><span style="font-size:0.5rem;position:absolute;bottom:2px;right:2px;font-weight:700;color:#ffb464;">1</span>';
        loopBtn.title = "Lặp 1 bài";
      } else if (loopMode === "all") {
        loopBtn.innerHTML = '<i class="fa-solid fa-repeat"></i>';
        loopBtn.title = "Lặp tất cả";
      } else {
        loopBtn.innerHTML = '<i class="fa-solid fa-repeat"></i>';
        loopBtn.title = "Không lặp";
      }
    }

    // Show pill on first play
    audioEl.addEventListener("play", function () {
      updatePlayIcon(); updateTitle();
      pill.classList.add("np-pill-show");
    });
    audioEl.addEventListener("pause", updatePlayIcon);
    audioEl.addEventListener("loadedmetadata", function () {
      updateTitle();
      timeTotal.textContent = formatTime(audioEl.duration);
    });
    audioEl.addEventListener("timeupdate", updateProgress);

    // Handle song end based on loop/shuffle mode
    audioEl.addEventListener("ended", function () {
      if (loopMode === "one") {
        audioEl.currentTime = 0;
        audioEl.play().catch(function () {});
      }
      // "all" and "off" are handled by the existing handleSongEnded in index.html
      // but we override for shuffle
      else if (shuffleOn) {
        goToSong("random");
      }
      // loopMode "off": let the existing ended handler in index.html handle it
    });

    function changeSong() {
      var list = AUDIO_PLAYLIST.map(function (s) { return s.file; });
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (audioEl.src.indexOf(list[i]) !== -1) { idx = i; break; }
      }
      return { list: list, idx: idx };
    }

    function goToSong(dir) {
      var c = changeSong();
      var newIdx;
      if (dir === "random") {
        do { newIdx = Math.floor(Math.random() * c.list.length); } while (newIdx === c.idx && c.list.length > 1);
      } else if (dir === "next") {
        newIdx = (c.idx + 1) % c.list.length;
      } else {
        newIdx = (c.idx - 1 + c.list.length) % c.list.length;
      }
      audioEl.src = c.list[newIdx];
      audioEl.play().catch(function () {});
    }

    // Click pill → open panel
    pill.addEventListener("click", function () {
      panel.classList.remove("hidden");
      updateTitle(); updateVolIcon(); updateLoopBtn();
      shuffleBtn.classList.toggle("np-active", shuffleOn);
    });

    // Close panel
    var backdrop = document.getElementById("np-backdrop");
    function closePanel() { panel.classList.add("hidden"); }
    closeBtn.addEventListener("click", function (e) { e.stopPropagation(); closePanel(); });
    backdrop.addEventListener("click", closePanel);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.classList.contains("hidden")) closePanel();
    });

    window.openNowPlaying = function () {
      panel.classList.remove("hidden");
      updateTitle(); updateVolIcon(); updateLoopBtn();
      shuffleBtn.classList.toggle("np-active", shuffleOn);
    };

    // Controls
    playBtn.addEventListener("click", function () {
      if (audioEl.paused) audioEl.play().catch(function () {});
      else audioEl.pause();
    });

    nextBtn.addEventListener("click", function () {
      goToSong(shuffleOn ? "random" : "next");
    });

    prevBtn.addEventListener("click", function () {
      if (audioEl.currentTime > 3) {
        audioEl.currentTime = 0;
      } else {
        goToSong("prev");
      }
    });

    // Seek
    seekWrap.addEventListener("click", function (e) {
      if (!audioEl.duration || !isFinite(audioEl.duration)) return;
      var rect = seekWrap.getBoundingClientRect();
      audioEl.currentTime = ((e.clientX - rect.left) / rect.width) * audioEl.duration;
    });

    // Loop
    loopBtn.addEventListener("click", function () {
      if (loopMode === "all") loopMode = "one";
      else if (loopMode === "one") loopMode = "off";
      else loopMode = "all";
      updateLoopBtn();
    });

    // Shuffle
    shuffleBtn.addEventListener("click", function () {
      shuffleOn = !shuffleOn;
      shuffleBtn.classList.toggle("np-active", shuffleOn);
      shuffleBtn.title = shuffleOn ? "Ngẫu nhiên: BẬT" : "Ngẫu nhiên: TẮT";
    });

    // Volume slider
    volSlider.addEventListener("input", function () {
      var v = parseInt(volSlider.value, 10) / 100;
      audioEl.volume = v;
      audioEl.muted = false;
      savedVol = v;
      updateVolIcon();
    });

    // Mute toggle
    volIcon.addEventListener("click", function () {
      if (audioEl.muted || audioEl.volume === 0) {
        audioEl.muted = false;
        audioEl.volume = savedVol > 0 ? savedVol : 0.5;
      } else {
        savedVol = audioEl.volume;
        audioEl.muted = true;
      }
      updateVolIcon();
    });

    // Keyboard shortcuts when panel is open
    document.addEventListener("keydown", function (e) {
      if (panel.classList.contains("hidden")) return;
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        if (audioEl.paused) audioEl.play().catch(function () {});
        else audioEl.pause();
      } else if (e.key === "ArrowRight") {
        audioEl.currentTime = Math.min(audioEl.currentTime + 5, audioEl.duration || 0);
      } else if (e.key === "ArrowLeft") {
        audioEl.currentTime = Math.max(audioEl.currentTime - 5, 0);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        audioEl.volume = Math.min(audioEl.volume + 0.1, 1);
        audioEl.muted = false;
        updateVolIcon();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        audioEl.volume = Math.max(audioEl.volume - 0.1, 0);
        updateVolIcon();
      } else if (e.key === "m" || e.key === "M") {
        audioEl.muted = !audioEl.muted;
        updateVolIcon();
      }
    });

    updateVolIcon();
  });
})();
