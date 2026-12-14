!(function () {
  let e = {
    newYear: document.querySelector(".new-year"),
    range: function (e, t) {
      return Math.floor(Math.random() * (t - e + 1) + e);
    },
    tetInfo: function () {
      // ?demo=giaothua: giả lập còn 30 giây nữa là giao thừa để xem thử hiệu ứng
      if (/[?&]demo=giaothua/.test(location.search)) {
        if (!e._demo) {
          e._demo = { t: Date.now() + 30000, year: new Date().getFullYear() + 1 };
        }
        return e._demo;
      }
      let today = new Date().toDateString();
      if (e._tet && e._tet.day === today) return e._tet;
      let tetDate;
      try {
        let now = new Date();
        let yr = now.getFullYear();
        let solar = Lunar.fromYmd(yr, 1, 1).getSolar();
        tetDate = new Date(solar.getYear(), solar.getMonth() - 1, solar.getDay());
        if (now > new Date(tetDate.getTime() + 14 * 86400000)) {
          solar = Lunar.fromYmd(yr + 1, 1, 1).getSolar();
          tetDate = new Date(solar.getYear(), solar.getMonth() - 1, solar.getDay());
        }
      } catch (err) {
        tetDate = new Date(2027, 1, 6);
      }
      e._tet = { day: today, t: tetDate.getTime(), year: tetDate.getFullYear() };
      return e._tet;
    },
    get period() {
      let info = e.tetInfo(),
        t = info.t,
        tetYear = info.year;
      window.__tetTarget = t;
      window.__tetYear = tetYear;
      n = new Date(),
        r = Math.floor((t - n) / 1e3),
        o = Math.floor(r / 60),
        l = Math.floor(o / 60),
        $ = Math.floor(l / 24);
      return (
        (l -= 24 * $),
        (o = o - 1440 * $ - 60 * l),
        (r = r - 86400 * $ - 3600 * l - 60 * o),
        $ < 0 && (($ = 0), (l = 0), (o = 0), (r = 0)),
        {
          year: tetYear - 1,
          days: $,
          hours: l,
          minutes: o,
          seconds: r,
        }
      );
    },
    element: function (e, t, n, r) {
      let o = document.createElement(t);
      return (
        (o.className = n),
        void 0 !== r && (o.innerHTML = r),
        e.appendChild(o),
        o
      );
    },
    year: function (t) {
      let n = new TimelineMax(),
        r = e.element(e.newYear, "div", t),
        o = "Welcome " + String(e.period.year + 1);
      for (let l = 0; l <= o.length - 1; l++) {
        let $ = e.element(r, "div", "digit", o.substr(l, 1));
        ($.style.top = 0 - 2 * $.clientHeight + "px"),
          n.to($, 0.5, { top: 0, opacity: 1, ease: Bounce.easeOut });
      }
      return r;
    },
    animate: function () {
      let t = e.year("year year1");
      e.year("year year2");
      
      // Get lunar date for today
      let lunarText = "";
      if (typeof Solar !== 'undefined') {
        try {
          let todayDate = new Date();
          let sDay = todayDate.getDate();
          let sMonth = todayDate.getMonth() + 1;
          let solarObj = Solar.fromDate(todayDate);
          let lunarObj = solarObj.getLunar();
          let lDay = lunarObj.getDay();
          let lMonth = lunarObj.getMonth();
          let absMonth = Math.abs(lMonth);
          const monthNames = {
            1: "Giêng", 2: "Hai", 3: "Ba", 4: "Tư", 5: "Năm", 6: "Sáu",
            7: "Bảy", 8: "Tám", 9: "Chín", 10: "Mười", 11: "Một", 12: "Chạp"
          };
          let mName = monthNames[absMonth] || absMonth.toString();
          if (lMonth < 0) {
            mName += " (nhuận)";
          }
          lunarText = `Hôm nay ${sDay}/${sMonth} · ${lDay} tháng ${mName} âm lịch`;
        } catch (err) {
          console.error("Error calculating lunar date:", err);
          lunarText = "Không thể tính lịch âm";
        }
      } else {
        lunarText = "Không thể tải lịch âm";
      }
      
      let lunarEl = e.element(e.newYear, "div", "lunar-date-container", lunarText);
      lunarEl.style.top = "100px";
      lunarEl.style.opacity = 0;

      let n = e.element(e.newYear, "div", "controls"),
        r = e.element(n, "div", "control days"),
        o = e.element(n, "div", "control hours"),
        l = e.element(n, "div", "control minutes"),
        $ = e.element(n, "div", "control seconds");
      (e.controls = { controls: n, days: r, hours: o, minutes: l, seconds: $ });
      
      e.element(
        e.newYear,
        "div",
        "centeredBox",
        `
          <pre id="typewriter" data-array=""></pre>
      `
      );

      e.render();
      let a = e.element(t, "div", "triangles"),
        i = new TimelineMax(),
        s = [];
      for (let c = 0; c <= 49; c++) {
        let d = new TimelineMax({ repeat: -1 }),
          u = e.element(a, "div", "triangle");
        u.style.top = "-50px";
        let p = e.range(0, 100) / 100,
          _ = 1 == e.range(1, 2) ? -1 : 1;
        d
          .set(u, { scale: e.range(10, 20) / 10 }, p)
          .to(u, 0.5, { opacity: 1 }, p)
          .to(
            u,
            1,
            {
              top: "200%",
              rotationZ: e.range(180, 360) * _,
              rotationX: e.range(180, 360) * _,
            },
            p
          )
          .to(u, 0.5, { opacity: 0 }, p + 0.5),
          i.add(d, 0),
          s.push(u);
      }
      let y = 0,
        m = function () {
          if (Math.abs(y - t.clientWidth) > 1) {
            for (let n = 0; n <= s.length - 1; n++)
              s[n].style.left = -5 + e.range(0, t.clientWidth) + "px";
            y = t.clientWidth;
          }
          setTimeout(m, 100);
        };
      return (
        m(),
        new TimelineMax()
          .to(r, 0.5, { top: 0, opacity: 1 }, 0)
          .to(o, 0.5, { top: 0, opacity: 1 }, 0.25)
          .to(l, 0.5, { top: 0, opacity: 1 }, 0.5)
          .to($, 0.5, { top: 0, opacity: 1 }, 0.75)
          .to(lunarEl, 0.5, { top: 0, opacity: 1 }, 1.0)
          .set(a, { opacity: 1 }, 3)
          .add(i, 3)
      );
    },
    // Đồng hồ lật số: mỗi ô dựng một lần, chỉ đổi DOM (và chạy hiệu ứng lật) khi số thay đổi
    flipSet: function (el, value, label) {
      if (!el._num) {
        el.innerHTML =
          '<div class="flip-card"><span class="flip-num"></span></div>' +
          '<div class="flip-label">' + label + "</div>";
        el._card = el.querySelector(".flip-card");
        el._num = el.querySelector(".flip-num");
      }
      let str = String(value).padStart(2, "0");
      if (el._val === str) return;
      el._num.textContent = str;
      if (el._val !== undefined) {
        el._card.classList.remove("flip-go");
        void el._card.offsetWidth;
        el._card.classList.add("flip-go");
      }
      el._val = str;
    },
    render: function () {
      let p = e.period;
      e.flipSet(e.controls.days, p.days, "Ngày");
      e.flipSet(e.controls.hours, p.hours, "Giờ");
      e.flipSet(e.controls.minutes, p.minutes, "Phút");
      e.flipSet(e.controls.seconds, p.seconds, "Giây");
      e.checkArrival();
      requestAnimationFrame(e.render);
    },
    checkArrival: function () {
      if (window.__newYearArrived) return;
      if (Date.now() >= e.tetInfo().t) {
        window.__newYearArrived = !0;
        document.dispatchEvent(new CustomEvent("newyear:arrived"));
      }
    },
  };
  e.animate();

  // Auto-update năm trên splash screen và document title
  try {
    let tetYr = e.period.year + 1;
    let thienCan = ['Canh','Tân','Nhâm','Quý','Giáp','Ất','Bính','Đinh','Mậu','Kỷ'];
    let diaChi = ['Thân','Dậu','Tuất','Hợi','Tý','Sửu','Dần','Mão','Thìn','Tỵ','Ngọ','Mùi'];
    let conGiap = ['🐵','🐓','🐶','🐷','🐭','🐃','🐯','🐱','🐲','🐍','🐴','🐐'];
    let canChi = thienCan[tetYr % 10] + ' ' + diaChi[tetYr % 12];
    window.__canChi = canChi;
    window.__zodiac = conGiap[tetYr % 12];
    let splashSub = document.querySelector('.splash-subtitle');
    if (splashSub) splashSub.textContent = '✨ ' + canChi + ' ' + window.__zodiac + ' — ' + tetYr + ' ✨';
    document.title = 'HAPPY NEW YEAR - ' + tetYr + ' | TUANFLUTE';
  } catch (err) {}
})();
