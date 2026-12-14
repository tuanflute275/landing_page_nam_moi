(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);
  var rawName = params.get("to");

  if (rawName && typeof arrayList !== "undefined") {
    // Lời chúc được dựng bằng textContent nên dùng tên gốc, không escape (tránh hiện "&amp;")
    var name = rawName.trim().slice(0, 40);
    if (name) {
      window.__greetName = name;
      var year = window.__tetYear || 2027;
      var greeting =
        "Chúc mừng năm mới " + name + "!\n" +
        "Chúc bạn năm mới " + year + " an khang, thịnh vượng và vạn sự như ý.";
      arrayList.length = 0;
      arrayList.push(greeting);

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
