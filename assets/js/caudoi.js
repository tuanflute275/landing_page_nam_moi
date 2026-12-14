/**
 * caudoi.js — Câu đối Tết: hiển thị câu đối truyền thống với styling thư pháp.
 */
(function () {
  "use strict";

  var CAU_DOI = [
    { left: "Tân niên hạnh phúc bình an tiến", right: "Xuân nhật vinh hoa phú quý lai", ngang: "Ngũ Phúc Lâm Môn" },
    { left: "Mai vàng nở rộ đón xuân sang", right: "Đào hồng khoe sắc chào năm mới", ngang: "Vạn Sự Như Ý" },
    { left: "Xuân về phúc đến gia đình ấm", right: "Tết đến lộc sinh sự nghiệp hưng", ngang: "Phát Tài Phát Lộc" },
    { left: "Năm cũ qua đi niềm vui mới", right: "Xuân sang đón nhận phúc lành dài", ngang: "An Khang Thịnh Vượng" },
    { left: "Đào nở hoa xuân hồng rực rỡ", right: "Mai khoe sắc tết vàng tươi sang", ngang: "Cung Chúc Tân Xuân" },
    { left: "Phúc mãn đường xuân hoa nở rộ", right: "Lộc đầy nhà tết trái sai cành", ngang: "Tấn Tài Tấn Lộc" },
    { left: "Giao thừa pháo nổ chào năm mới", right: "Mùng một hoa khai đón phúc lành", ngang: "Xuân Mới Phúc Mới" },
    { left: "Thịnh vượng an khang gia đạo thuận", right: "Vinh quang phú quý tử tôn hiền", ngang: "Kim Ngọc Mãn Đường" },
  ];

  document.addEventListener("DOMContentLoaded", function () {
    var container = document.getElementById("caudoi-section");
    if (!container) return;

    var pair = CAU_DOI[Math.floor(Math.random() * CAU_DOI.length)];

    container.innerHTML =
      '<div class="caudoi-wrap">' +
        '<div class="caudoi-scroll caudoi-left">' +
          '<div class="caudoi-text">' + verticalText(pair.left) + '</div>' +
        '</div>' +
        '<div class="caudoi-center">' +
          '<div class="caudoi-ngang">' + pair.ngang + '</div>' +
          '<div class="caudoi-ornament">🏮</div>' +
        '</div>' +
        '<div class="caudoi-scroll caudoi-right">' +
          '<div class="caudoi-text">' + verticalText(pair.right) + '</div>' +
        '</div>' +
      '</div>';

    setTimeout(function () {
      container.classList.add("caudoi-visible");
    }, 500);
  });

  function verticalText(str) {
    var html = "";
    for (var i = 0; i < str.length; i++) {
      if (str[i] === " ") {
        html += '<span class="caudoi-char">&nbsp;</span>';
      } else {
        html += '<span class="caudoi-char">' + str[i] + '</span>';
      }
    }
    return html;
  }
})();
