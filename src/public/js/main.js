// Copy to clipboard helper
function copyField(fieldId) {
  var el = document.getElementById(fieldId);
  if (!el) return;
  navigator.clipboard.writeText(el.value).then(function () {
    var btn = el.nextElementSibling;
    if (btn) {
      var original = btn.innerHTML;
      btn.innerHTML = '<i class="bi bi-check-lg"></i>';
      btn.classList.add("btn-success");
      btn.classList.remove("btn-outline-primary", "btn-outline-danger");
      setTimeout(function () {
        btn.innerHTML = original;
        btn.classList.remove("btn-success");
        btn.classList.add("btn-outline-primary");
      }, 1500);
    }
  });
}
