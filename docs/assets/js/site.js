// Theme switch, mobile menu, publication filter, "Bib" buttons, the contact form and the CV fade-in.
// Loaded in <head> so the theme is set before the page is first painted.
(function () {
  var KEY = "theme";
  var root = document.documentElement;

  function storedTheme() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "light" || value === "dark" ? value : null;
    } catch (e) {
      return null;
    }
  }

  function systemTheme() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  root.setAttribute("data-theme", storedTheme() || systemTheme());
  root.classList.add("js"); // lets the stylesheet hide things that this script will reveal

  // Fades CV cards in as they scroll into view.
  function setupReveal() {
    var items = document.querySelectorAll(".reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(items, function (item) {
        item.classList.add("in");
      });
      return;
    }
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    Array.prototype.forEach.call(items, function (item) {
      observer.observe(item);
    });
  }

  function setupTheme() {
    var button = document.getElementById("theme-toggle");
    if (!button) return;
    button.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {
        /* private mode: the choice just won't persist */
      }
    });
  }

  function setupMenu() {
    var navbar = document.querySelector(".navbar");
    var button = document.getElementById("nav-toggle");
    if (!navbar || !button) return;
    button.addEventListener("click", function () {
      var open = navbar.classList.toggle("open");
      button.setAttribute("aria-expanded", String(open));
    });
  }

  function setupBibButtons() {
    document.addEventListener("click", function (event) {
      var button = event.target.closest(".bib-toggle");
      if (!button) return;
      var bib = button.closest(".pub-body").querySelector(".bibtex");
      if (!bib) return;
      bib.hidden = !bib.hidden;
      button.setAttribute("aria-expanded", String(!bib.hidden));
    });
  }

  function setupFilter() {
    var search = document.getElementById("bib-search");
    var empty = document.getElementById("bib-empty");
    if (!search) return;
    var groups = document.querySelectorAll("#publications .year-group");
    search.addEventListener("input", function () {
      var query = search.value.trim().toLowerCase();
      var anyVisible = false;
      Array.prototype.forEach.call(groups, function (group) {
        var visibleInGroup = false;
        Array.prototype.forEach.call(group.querySelectorAll(".pub"), function (item) {
          var match = !query || item.textContent.toLowerCase().indexOf(query) !== -1;
          item.hidden = !match;
          if (match) visibleInGroup = true;
        });
        group.hidden = !visibleInGroup;
        if (visibleInGroup) anyVisible = true;
      });
      if (empty) empty.hidden = anyVisible;
    });
  }

  // Sends the form in the background so the visitor stays on the page.
  // If this script fails to load, the form still works as a normal form post.
  function setupContactForm() {
    var form = document.getElementById("contact-form");
    var status = document.getElementById("form-status");
    if (!form || !status || !window.fetch) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      status.className = "form-status";
      status.textContent = "Sending…";
      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
      })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          form.reset();
          status.className = "form-status ok";
          status.textContent = "Thanks, your message was sent.";
        })
        .catch(function () {
          status.className = "form-status error";
          status.textContent = "Sorry, the message could not be sent. Please try again in a moment.";
        })
        .then(function () {
          button.disabled = false;
        });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    setupTheme();
    setupMenu();
    setupBibButtons();
    setupFilter();
    setupContactForm();
    setupReveal();
  });
})();
