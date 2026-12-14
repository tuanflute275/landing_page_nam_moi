(function () {
  "use strict";

  // Lời chúc theo người nhận (?rel=): dùng cho lời chúc trên trang và trên thiệp ảnh
  var REL = {
    friend: {
      salute: "Thân gửi",
      greeting: function (n, y) {
        return "Chúc mừng năm mới " + n + "!\nChúc bạn năm " + y + " an khang, thịnh vượng và vạn sự như ý.";
      },
      card: ["Chúc bạn năm mới an khang thịnh vượng,", "vạn sự như ý, tài lộc đầy nhà,", "sức khoẻ dồi dào, hạnh phúc tràn đầy."],
    },
    family: {
      salute: "Kính gửi",
      greeting: function (n, y) {
        return "Kính chúc " + n + " năm mới " + y + " dồi dào sức khoẻ,\nluôn bình an, vui vẻ và mãi là chỗ dựa của cả nhà.";
      },
      card: ["Kính chúc năm mới dồi dào sức khoẻ,", "an khang trường thọ, vui vầy con cháu,", "gia đình đầm ấm, phúc lộc đong đầy."],
    },
    love: {
      salute: "Gửi người thương",
      greeting: function (n, y) {
        return "Năm mới " + y + " rồi " + n + " ơi!\nChúc người thương luôn rạng rỡ, và mình mãi bên nhau nhé.";
      },
      card: ["Chúc người thương năm mới luôn rạng rỡ,", "bình an, hạnh phúc và thật nhiều yêu thương,", "để mình cùng nhau đi qua thêm nhiều mùa xuân."],
    },
    boss: {
      salute: "Kính gửi",
      greeting: function (n, y) {
        return "Kính chúc " + n + " năm mới " + y + " an khang thịnh vượng,\nsự nghiệp thăng tiến, mọi kế hoạch đều thành công.";
      },
      card: ["Kính chúc năm mới an khang thịnh vượng,", "sự nghiệp vững vàng, công việc hanh thông,", "vạn sự như ý, thành công rực rỡ."],
    },
    teacher: {
      salute: "Kính gửi",
      greeting: function (n, y) {
        return "Kính chúc " + n + " năm mới " + y + " mạnh khoẻ, hạnh phúc,\nluôn tràn đầy nhiệt huyết với những lớp học trò.";
      },
      card: ["Kính chúc năm mới mạnh khoẻ, bình an,", "luôn tràn đầy nhiệt huyết và niềm vui,", "gia đình hạnh phúc, vạn sự như ý."],
    },
  };

  function rel(key) {
    return REL[key] || REL.friend;
  }

  window.TetGreetings = {
    salute: function (key) {
      return rel(key).salute;
    },
    cardLines: function (key) {
      return rel(key).card;
    },
  };

  var params = new URLSearchParams(window.location.search);
  var rawName = params.get("to");

  if (rawName && typeof arrayList !== "undefined") {
    // Lời chúc được dựng bằng textContent nên dùng tên gốc, không escape (tránh hiện "&amp;")
    var name = rawName.trim().slice(0, 40);
    if (name) {
      window.__greetName = name;
      var year = window.__tetYear || 2027;
      arrayList.length = 0;
      arrayList.push(rel(params.get("rel")).greeting(name, year));

      var avatarId = params.get("avatar");
      if (avatarId && /^[a-f0-9]{12}$/.test(avatarId)) {
        var centeredBox = document.querySelector(".centeredBox");
        if (centeredBox) {
          var avatarImg = document.createElement("img");
          avatarImg.className = "greeting-avatar";
          avatarImg.alt = "Ảnh của " + name;
          avatarImg.src = "/api/avatar?id=" + encodeURIComponent(avatarId);
          avatarImg.onerror = function () { avatarImg.remove(); };
          centeredBox.insertBefore(avatarImg, centeredBox.firstChild);
        }
      }
    }
  }
})();
