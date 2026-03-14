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

// Toggle password visibility for admin UI secret fields
function toggleSecretVisibility(fieldId, buttonEl) {
  var el = document.getElementById(fieldId);
  if (!el) return;
  var isPassword = el.getAttribute("type") === "password";
  el.setAttribute("type", isPassword ? "text" : "password");
  if (buttonEl) {
    buttonEl.innerHTML = isPassword
      ? '<i class="bi bi-eye-slash"></i>'
      : '<i class="bi bi-eye"></i>';
  }
}
