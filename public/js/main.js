// Copy to clipboard helper
document.addEventListener("DOMContentLoaded", function () {
  var sidebar = document.getElementById("sidebar");
  var toggleBtn = document.getElementById("sidebarMobileToggle");
  var backdrop = document.getElementById("sidebarBackdrop");

  if (!sidebar || !toggleBtn || !backdrop) {
    return;
  }

  function setSidebarState(isOpen) {
    sidebar.classList.toggle("show", isOpen);
    backdrop.classList.toggle("show", isOpen);
    document.body.classList.toggle("sidebar-open", isOpen);
    toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }

  toggleBtn.addEventListener("click", function () {
    setSidebarState(!sidebar.classList.contains("show"));
  });

  backdrop.addEventListener("click", function () {
    setSidebarState(false);
  });

  sidebar.querySelectorAll("a.nav-link").forEach(function (link) {
    link.addEventListener("click", function () {
      if (window.innerWidth < 992) {
        setSidebarState(false);
      }
    });
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth >= 992) {
      setSidebarState(false);
    }
  });
});

document.addEventListener("DOMContentLoaded", function () {
  var landingNav = document.getElementById("landingMobileNav");
  var landingToggle = document.getElementById("landingNavToggle");
  var landingClose = document.getElementById("landingNavClose");
  var landingBackdrop = document.getElementById("landingNavBackdrop");

  if (!landingNav || !landingToggle || !landingBackdrop) {
    return;
  }

  function setLandingNavState(isOpen) {
    landingNav.classList.toggle("show", isOpen);
    landingBackdrop.classList.toggle("show", isOpen);
    document.body.classList.toggle("landing-nav-open", isOpen);
    landingToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    landingNav.setAttribute("aria-hidden", isOpen ? "false" : "true");
  }

  landingToggle.addEventListener("click", function () {
    setLandingNavState(!landingNav.classList.contains("show"));
  });

  if (landingClose) {
    landingClose.addEventListener("click", function () {
      setLandingNavState(false);
    });
  }

  landingBackdrop.addEventListener("click", function () {
    setLandingNavState(false);
  });

  landingNav.querySelectorAll("a.nav-link").forEach(function (link) {
    link.addEventListener("click", function () {
      setLandingNavState(false);
    });
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth >= 992) {
      setLandingNavState(false);
    }
  });
});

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
