// Visitors who open the old web test version with no link code go to the KidArmor page.
// Teacher-update, pairing and case links (they carry a # code) still open here, and so does
// anyone who already saved records in this browser.
(function () {
  try {
    if (location.hash || location.search) return;
    if (window.self !== window.top) return;
    var keys = ["papertrail.v3", "papertrail.v2", "papertrail.v1"];
    for (var i = 0; i < keys.length; i++) { if (localStorage.getItem(keys[i])) return; }
    location.replace("https://coastlinecode.com/kidarmor/");
  } catch (e) {}
})();
