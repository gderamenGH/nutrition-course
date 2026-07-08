/* =========================================================
   Курс нутрициологии — клиентская логика
   Тема (localStorage), поиск по DOM, автосборка оглавления,
   мобильная навигация. Никаких fetch() — весь контент уже в DOM.
   ========================================================= */
(function () {
  "use strict";

  var THEME_KEY = "nutri-course-theme";
  var root = document.documentElement;

  /* ---------------- Тема ---------------- */

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    var btn = document.getElementById("theme-toggle");
    if (btn) btn.textContent = theme === "dark" ? "☀️" : "🌙";
  }

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    if (!saved) {
      saved = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    applyTheme(saved);
  }

  function toggleTheme() {
    var current = root.getAttribute("data-theme") === "dark" ? "dark" : "light";
    var next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  }

  /* ---------------- Оглавление (строится из уже отрендеренных заголовков) ---------------- */

  var tocIndex = []; // {id, level, text, moduleNum}

  function buildToc() {
    var navRoot = document.getElementById("toc-nav");
    var modules = document.querySelectorAll("#view-modules .module");
    if (!navRoot || !modules.length) return;

    modules.forEach(function (moduleEl) {
      var num = moduleEl.getAttribute("data-num");
      var title = moduleEl.getAttribute("data-title") || "";

      var details = document.createElement("details");
      details.className = "toc-module";
      details.setAttribute("data-module-num", num);

      var summary = document.createElement("summary");
      summary.innerHTML = '<span class="toc-module-num">М' + num + '.</span> <span>' + escapeHtml(title) + "</span>";
      summary.addEventListener("click", function (e) {
        // клик по самому summary тоже переходит к модулю, если не по стрелке раскрытия
      });
      details.appendChild(summary);

      var jumpWrap = document.createElement("div");
      var jumpLink = document.createElement("a");
      jumpLink.href = "#module-" + pad2(num);
      jumpLink.className = "toc-sub";
      jumpWrap.appendChild(jumpLink);

      var list = document.createElement("ul");
      list.className = "toc-sub";

      var headings = moduleEl.querySelectorAll("h2, h3");
      headings.forEach(function (h) {
        if (!h.id) return;
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = "#" + h.id;
        a.textContent = h.textContent;
        a.className = h.tagName.toLowerCase() === "h3" ? "toc-h3" : "toc-h2";
        li.appendChild(a);
        list.appendChild(li);
        tocIndex.push({ id: h.id, level: h.tagName.toLowerCase(), text: h.textContent, moduleNum: num });
      });

      details.appendChild(list);
      navRoot.appendChild(details);
    });

    // раскрыть первый модуль по умолчанию
    var first = navRoot.querySelector(".toc-module");
    if (first) first.open = true;
  }

  function pad2(n) {
    n = String(n);
    return n.length < 2 ? "0" + n : n;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /* ---------------- Открытие ancestor <details> при переходе по якорю ---------------- */

  /* Риск: id заголовков строятся из кириллического текста (slugify_unicode в
     build.py), например "m05-3-белки". location.hash в разных браузерах
     (особенно Firefox/Safari при прямом вводе адреса или при некоторых
     программных присвоениях) может отдавать кириллическую часть id то в
     "сыром" виде, то percent-encoded (%D0%B1...) - пробуем оба варианта,
     прежде чем считать ссылку битой. */
  function findById(rawId) {
    var el = document.getElementById(rawId);
    if (el) return el;
    try {
      var decoded = decodeURIComponent(rawId);
      if (decoded !== rawId) {
        el = document.getElementById(decoded);
        if (el) return el;
      }
    } catch (e) { /* некорректная %-последовательность - игнорируем */ }
    try {
      var encoded = encodeURIComponent(rawId);
      if (encoded !== rawId) {
        el = document.getElementById(encoded);
        if (el) return el;
      }
    } catch (e) {}
    return null;
  }

  function revealTarget(id) {
    var el = findById(id);
    if (!el) return null;
    var node = el;
    while (node) {
      if (node.tagName === "DETAILS") node.open = true;
      node = node.parentElement;
    }
    // также раскрыть соответствующий пункт в сайдбаре
    var moduleEl = el.closest(".module");
    if (moduleEl) {
      var num = moduleEl.getAttribute("data-num");
      var tocDetails = document.querySelector('.toc-module[data-module-num="' + num + '"]');
      if (tocDetails) tocDetails.open = true;
    }
    return el;
  }

  function goToId(id) {
    // Навигация всегда идёт через изменение location.hash -> router();
    // это единая точка входа и для перехода между модулями (#module-05),
    // и для перехода к заголовку внутри модуля (#m05-3-...).
    if (window.location.hash.slice(1) === id) {
      router();
    } else {
      window.location.hash = id;
    }
  }

  /* ---------------- Клиентский роутинг: главная / модуль (раунд 3) ---------------- */
  /* Формат «онлайн-платформа» (Coursera/Stepik): главная страница — сетка
     карточек 20 модулей, страница модуля показывает только один <section
     class="module"> за раз. Весь контент по-прежнему в DOM (собран
     build.py), fetch() не используется — переключение видимости через
     атрибут hidden. Роутинг — по location.hash, без сервера. */

  function parseModuleNum(hashId) {
    var m = /^module-(\d{2})$/.exec(hashId);
    if (m) return parseInt(m[1], 10);
    var m2 = /^m(\d{2})-/.exec(hashId);
    if (m2) return parseInt(m2[1], 10);
    return null;
  }

  function updateActiveTocModule(num) {
    document.querySelectorAll(".toc-module").forEach(function (d) {
      var isActive = d.getAttribute("data-module-num") === String(num);
      d.classList.toggle("active-module", isActive);
      if (isActive) d.open = true;
    });
  }

  function showHome() {
    var home = document.getElementById("view-home");
    var mods = document.getElementById("view-modules");
    if (home) home.hidden = false;
    if (mods) mods.hidden = true;
    document.body.classList.remove("is-module-view");
    document.title = COURSE_TITLE_FOR_TAB + " — Программа курса";
    window.scrollTo(0, 0);
  }

  function showModule(num, scrollToId) {
    var id = "module-" + pad2(num);
    var target = document.getElementById(id);
    if (!target) { showHome(); return; }

    var home = document.getElementById("view-home");
    var mods = document.getElementById("view-modules");
    if (home) home.hidden = true;
    if (mods) mods.hidden = false;

    document.querySelectorAll("#view-modules .module").forEach(function (el) {
      el.hidden = el.id !== id;
    });
    document.body.classList.add("is-module-view");

    var title = target.getAttribute("data-title") || "";
    document.title = "Модуль " + num + ". " + title + " — " + COURSE_TITLE_FOR_TAB;

    if (scrollToId) {
      var el = revealTarget(scrollToId);
      if (el) {
        // раскрытие <details> меняет layout — скроллим на следующем кадре
        requestAnimationFrame(function () {
          el.scrollIntoView({ behavior: "auto", block: "start" });
        });
      }
    } else {
      revealTarget(id);
      window.scrollTo(0, 0);
    }
    updateActiveTocModule(num);
  }

  function router() {
    var hash = window.location.hash.slice(1);
    if (!hash || hash === "home") {
      showHome();
      return;
    }
    var num = parseModuleNum(hash);
    if (num === null) {
      showHome();
      return;
    }
    var moduleId = "module-" + pad2(num);
    showModule(num, hash === moduleId ? null : hash);
  }

  var COURSE_TITLE_FOR_TAB = document.title;

  /* ---------------- Поиск по всему тексту курса ---------------- */

  var searchIndex = []; // {id, moduleNum, moduleTitle, headingText, text}

  function buildSearchIndex() {
    var modules = document.querySelectorAll("#view-modules .module");
    modules.forEach(function (moduleEl) {
      var num = moduleEl.getAttribute("data-num");
      var title = moduleEl.getAttribute("data-title") || "";
      var blocks = moduleEl.querySelectorAll("h2, h3, h4, p, li, td, th, summary");
      var currentHeadingId = "module-" + pad2(num);
      var currentHeadingText = "Модуль " + num + ". " + title;

      blocks.forEach(function (block) {
        var tag = block.tagName.toLowerCase();
        if (tag === "h2" || tag === "h3" || tag === "h4") {
          if (block.id) {
            currentHeadingId = block.id;
            currentHeadingText = block.textContent.trim();
          }
          return; // заголовок сам как отдельная запись индекса
        }
        var text = block.textContent.trim();
        if (text.length < 3) return;
        searchIndex.push({
          id: currentHeadingId,
          moduleNum: num,
          moduleTitle: title,
          headingText: currentHeadingText,
          text: text
        });
      });

      // сами заголовки тоже ищем
      moduleEl.querySelectorAll("h1, h2, h3, h4").forEach(function (h) {
        if (!h.id) return;
        searchIndex.push({
          id: h.id,
          moduleNum: num,
          moduleTitle: title,
          headingText: h.textContent.trim(),
          text: ""
        });
      });
    });
  }

  function normalize(s) {
    return s.toLowerCase();
  }

  function search(query) {
    var q = normalize(query.trim());
    if (q.length < 2) return [];
    var results = [];
    var seenIds = {};
    for (var i = 0; i < searchIndex.length && results.length < 40; i++) {
      var item = searchIndex[i];
      var haystack = normalize(item.headingText + " " + item.text);
      if (haystack.indexOf(q) !== -1) {
        var key = item.id + "|" + item.text.slice(0, 30);
        if (seenIds[key]) continue;
        seenIds[key] = true;
        results.push(item);
      }
    }
    return results;
  }

  function highlight(text, q) {
    var idx = normalize(text).indexOf(normalize(q));
    if (idx === -1) return escapeHtml(text.slice(0, 140));
    var start = Math.max(0, idx - 40);
    var end = Math.min(text.length, idx + q.length + 80);
    var snippet = (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
    var relIdx = idx - start + (start > 0 ? 1 : 0);
    var before = escapeHtml(snippet.slice(0, relIdx));
    var match = escapeHtml(snippet.slice(relIdx, relIdx + q.length));
    var after = escapeHtml(snippet.slice(relIdx + q.length));
    return before + "<mark>" + match + "</mark>" + after;
  }

  function renderSearchResults(query, results) {
    var box = document.getElementById("search-results");
    if (!box) return;
    if (!results.length) {
      box.innerHTML = '<div class="search-result-empty">Ничего не найдено по запросу «' + escapeHtml(query) + '»</div>';
      box.classList.add("open");
      return;
    }
    var html = results.map(function (r) {
      var snippetSource = r.text || r.headingText;
      return (
        '<a class="search-result-item" data-id="' + r.id + '">' +
        '<div class="search-result-module">Модуль ' + r.moduleNum + " · " + escapeHtml(r.moduleTitle) + "</div>" +
        '<div class="search-result-heading">' + escapeHtml(r.headingText) + "</div>" +
        (r.text ? '<div class="search-result-snippet">' + highlight(snippetSource, query) + "</div>" : "") +
        "</a>"
      );
    }).join("");
    box.innerHTML = html;
    box.classList.add("open");

    box.querySelectorAll(".search-result-item").forEach(function (el) {
      el.addEventListener("click", function () {
        goToId(el.getAttribute("data-id"));
        box.classList.remove("open");
        document.getElementById("search-input").value = "";
      });
    });
  }

  var searchDebounceTimer = null;

  function initSearch() {
    var input = document.getElementById("search-input");
    var box = document.getElementById("search-results");
    if (!input) return;

    input.addEventListener("input", function () {
      clearTimeout(searchDebounceTimer);
      var value = input.value;
      searchDebounceTimer = setTimeout(function () {
        if (value.trim().length < 2) {
          box.classList.remove("open");
          return;
        }
        var results = search(value);
        renderSearchResults(value, results);
      }, 150);
    });

    document.addEventListener("click", function (e) {
      if (!e.target.closest(".search-box")) {
        box.classList.remove("open");
      }
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        box.classList.remove("open");
        input.blur();
      }
    });
  }

  /* ---------------- Мобильная навигация ---------------- */

  function initMobileNav() {
    var toggle = document.getElementById("mobile-toggle");
    var sidebar = document.getElementById("sidebar");
    var overlay = document.getElementById("sidebar-overlay");
    if (!toggle || !sidebar || !overlay) return;

    function open() {
      sidebar.classList.add("open");
      overlay.classList.add("open");
      toggle.setAttribute("aria-expanded", "true");
    }
    function close() {
      sidebar.classList.remove("open");
      overlay.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    }
    toggle.addEventListener("click", function () {
      if (sidebar.classList.contains("open")) close(); else open();
    });
    overlay.addEventListener("click", close);
    sidebar.addEventListener("click", function (e) {
      if (e.target.tagName === "A") close();
    });
  }

  /* ---------------- Ссылки внутри контента (плавный переход + раскрытие details) ---------------- */

  function initContentLinks() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[href^='#']");
      if (!a) return;
      var id = a.getAttribute("href").slice(1);
      if (!id) return;
      var el = findById(id);
      if (!el) return;
      e.preventDefault();
      goToId(id);
    });
  }

  /* ---------------- Кнопка "наверх" ---------------- */

  function initBackToTop() {
    var btn = document.getElementById("back-to-top");
    if (!btn) return;
    window.addEventListener("scroll", function () {
      if (window.scrollY > 500) btn.classList.add("visible");
      else btn.classList.remove("visible");
    }, { passive: true });
    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ---------------- Подсветка активного раздела в сайдбаре ---------------- */

  function initActiveHighlight() {
    var headingLinks = {};
    document.querySelectorAll(".toc-sub a").forEach(function (a) {
      headingLinks[a.getAttribute("href").slice(1)] = a;
    });
    var targets = Object.keys(headingLinks).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (!targets.length || !("IntersectionObserver" in window)) return;

    var activeEl = null;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          if (activeEl) activeEl.classList.remove("active");
          activeEl = headingLinks[entry.target.id];
          if (activeEl) activeEl.classList.add("active");
        }
      });
    }, { rootMargin: "-80px 0px -70% 0px" });

    targets.forEach(function (t) { observer.observe(t); });
  }

  /* ---------------- Инициализация ---------------- */

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    buildToc();
    buildSearchIndex();
    initSearch();
    initMobileNav();
    initContentLinks();
    initBackToTop();
    initActiveHighlight();

    var themeBtn = document.getElementById("theme-toggle");
    if (themeBtn) themeBtn.addEventListener("click", toggleTheme);

    // Роутинг (раунд 3): начальное состояние по текущему hash + реакция на
    // навигацию назад/вперёд в браузере и на программные изменения hash.
    window.addEventListener("hashchange", router);
    router();
  });
})();
