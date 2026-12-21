// Theme switch, mobile menu, publication filter, "Bib" buttons, the contact form and the CV page's motion.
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

  // Dark unless the visitor has picked light with the switch. Change DEFAULT_THEME to "light" to flip that.
  var DEFAULT_THEME = "dark";

  root.setAttribute("data-theme", storedTheme() || DEFAULT_THEME);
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
    var waiting = Array.prototype.slice.call(items);
    function show(item) {
      item.classList.add("in");
      observer.unobserve(item);
      waiting.splice(waiting.indexOf(item), 1);
    }
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) show(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    waiting.forEach(function (item) {
      observer.observe(item);
    });

    // Anything the reader has already jumped past (End key, a restored scroll position)
    // is shown straight away rather than left blank above them.
    var queued = false;
    function showSkipped() {
      queued = false;
      waiting.slice().forEach(function (item) {
        if (item.getBoundingClientRect().bottom < 0) show(item);
      });
    }
    window.addEventListener(
      "scroll",
      function () {
        if (queued || !waiting.length) return;
        queued = true;
        window.requestAnimationFrame(showSkipped);
      },
      { passive: true }
    );
    showSkipped();
  }

  // CV timelines: the line fills, and each dot lights up, as the page scrolls past them.
  var refreshTimelines = function () {};
  function setupTimelines() {
    var lines = document.querySelectorAll(".timeline");
    if (!lines.length) return;
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var queued = false;

    function update() {
      queued = false;
      var mark = window.innerHeight * 0.62; // how far down the screen counts as "reached"
      var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      Array.prototype.forEach.call(lines, function (line) {
        var box = line.getBoundingClientRect();
        var done = still || atBottom;
        var progress = done ? 1 : Math.max(0, Math.min(1, (mark - box.top) / box.height));
        line.style.setProperty("--progress", progress.toFixed(4));
        Array.prototype.forEach.call(line.querySelectorAll(".entry"), function (entry) {
          var dotY = entry.getBoundingClientRect().top + 36;
          entry.classList.toggle("passed", done || dotY <= mark);
        });
      });
    }

    refreshTimelines = function () {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", refreshTimelines, { passive: true });
    window.addEventListener("resize", refreshTimelines);
    update();
  }

  // Filter buttons (CV projects): show one category and replay the entrance of what remains.
  function setupFilters() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-filter-group]"), function (group) {
      var buttons = group.querySelectorAll(".filter-btn");
      var items = group.querySelectorAll("[data-category]");
      group.addEventListener("click", function (event) {
        var chosen = event.target.closest(".filter-btn");
        if (!chosen) return;
        var wanted = chosen.getAttribute("data-filter");
        Array.prototype.forEach.call(buttons, function (button) {
          var on = button === chosen;
          button.classList.toggle("active", on);
          button.setAttribute("aria-pressed", String(on));
        });
        var position = 0;
        Array.prototype.forEach.call(items, function (item) {
          var match = wanted === "all" || item.getAttribute("data-category") === wanted;
          item.hidden = !match;
          if (!match) return;
          item.style.setProperty("--i", position++);
          item.style.transition = "none"; // jump to the hidden state, then animate back in
          item.classList.remove("in");
        });
        void group.offsetWidth;
        Array.prototype.forEach.call(items, function (item) {
          if (item.hidden) return;
          item.style.transition = "";
          item.classList.add("in");
        });
        refreshTimelines();
      });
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
    setupTimelines();
    setupFilters();
  });
})();
