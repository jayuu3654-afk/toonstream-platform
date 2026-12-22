(function () {
  if (window.__toonFeaturesLoaded) return;
  window.__toonFeaturesLoaded = true;

  const LS_WATCHLIST = "ts_watchlist_v1";
  const LS_CONTINUE = "ts_continue_v1";
  const LS_RECENT_SEARCH = "ts_recent_search_v1";

  const path = window.location.pathname;
  const isSeriesPage = path.startsWith("/series/");
  const isMoviePage = path.startsWith("/movies/");
  const isEpisodePage = path.startsWith("/episode/");

  function readLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeLS(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function esc(str = "") {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg, ok = true) {
    const el = document.createElement("div");
    el.textContent = msg;
    el.style.cssText = `
      position:fixed;bottom:84px;right:18px;z-index:2147483000;
      padding:10px 16px;border-radius:10px;font:600 13px/1.3 system-ui,sans-serif;
      color:#fff;background:${ok ? "#059669" : "#e11d48"};
      box-shadow:0 10px 30px rgba(0,0,0,.4);opacity:0;transform:translateY(8px);
      transition:all .2s ease;
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => { el.style.opacity = "1"; el.style.transform = "translateY(0)"; });
    setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 220); }, 2600);
  }

  function getPageMeta() {
    const titleEl = document.querySelector("h1.entry-title, h1");
    const ogTitle = document.querySelector('meta[property="og:title"]')?.content;
    const posterEl = document.querySelector(".post-thumbnail img, .TPostBg img, img.wp-post-image");
    const ogImg = document.querySelector('meta[property="og:image"]')?.content;
    return {
      title: (titleEl?.textContent || ogTitle || document.title || "").trim().slice(0, 160),
      url: path,
      poster: posterEl?.src || ogImg || "/public/img/toonstream-no-image-found.png",
      type: isMoviePage ? "movie" : isEpisodePage ? "episode" : "series"
    };
  }

  // ---- STYLES ----
  const style = document.createElement("style");
  style.textContent = `
    .ts-dock {
      position: fixed; right: 16px; bottom: 18px; z-index: 99990;
      display: flex; gap: 8px; align-items: center;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .ts-btn {
      border: 1px solid rgba(255,255,255,.14);
      background: rgba(15,23,42,.92); color: #f8fafc;
      backdrop-filter: blur(8px);
      padding: 9px 14px; border-radius: 999px;
      font: 600 12px/1 system-ui,sans-serif; cursor: pointer;
      box-shadow: 0 8px 24px rgba(0,0,0,.38);
      transition: transform .15s, background .15s;
    }
    .ts-btn:hover { transform: translateY(-2px); background: rgba(30,41,59,.98); }
    .ts-btn-primary { background: linear-gradient(135deg,#6366f1,#8b5cf6); border-color: transparent; }
    .ts-btn-danger { background: rgba(190,18,60,.9); border-color: transparent; }
    .ts-btn-saved { background: #059669; border-color: transparent; }

    .ts-modal-bg {
      position: fixed; inset: 0; z-index: 99995;
      background: rgba(2,6,23,.74); backdrop-filter: blur(4px);
      display: none; align-items: center; justify-content: center; padding: 16px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .ts-modal-bg.open { display: flex; }
    .ts-modal {
      width: 100%; max-width: 680px; max-height: 85vh; overflow: hidden;
      display: flex; flex-direction: column;
      background: #0f172a; color: #f1f5f9;
      border: 1px solid rgba(255,255,255,.12); border-radius: 16px;
      box-shadow: 0 24px 64px rgba(0,0,0,.6);
    }
    .ts-modal-hd {
      display: flex; justify-content: space-between; align-items: center;
      padding: 14px 18px; border-bottom: 1px solid rgba(255,255,255,.08);
    }
    .ts-modal-hd h3 { margin: 0; font-size: 16px; color: #fff; }
    .ts-close {
      background: transparent; border: none; color: #94a3b8;
      font-size: 22px; line-height: 1; cursor: pointer;
    }
    .ts-tabs {
      display: flex; gap: 6px; padding: 10px 18px;
      border-bottom: 1px solid rgba(255,255,255,.08); overflow-x: auto;
    }
    .ts-tab {
      background: #1e293b; color: #cbd5e1; border: none;
      padding: 7px 12px; border-radius: 8px; font: 600 12px/1 system-ui,sans-serif;
      cursor: pointer; white-space: nowrap;
    }
    .ts-tab.active { background: #6366f1; color: #fff; }
    .ts-modal-bd { padding: 14px 18px; overflow-y: auto; flex: 1; }
    .ts-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px;
    }
    .ts-card {
      background: #1e293b; border-radius: 10px; overflow: hidden;
      border: 1px solid rgba(255,255,255,.06); position: relative;
      text-decoration: none; color: #f8fafc; display: block;
    }
    .ts-card img { width: 100%; height: 190px; object-fit: cover; display: block; background: #020617; }
    .ts-card-info { padding: 8px 10px; }
    .ts-card-title { font-size: 12px; font-weight: 600; line-height: 1.3; margin: 0; }
    .ts-card-sub { font-size: 11px; color: #94a3b8; margin-top: 3px; }
    .ts-card-rm {
      position: absolute; top: 6px; right: 6px;
      background: rgba(0,0,0,.72); color: #fff; border: none;
      width: 22px; height: 22px; border-radius: 50%; cursor: pointer; font-size: 12px;
    }
    .ts-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
    .ts-field label { font-size: 12px; color: #94a3b8; font-weight: 600; }
    .ts-field input, .ts-field select, .ts-field textarea {
      background: #1e293b; border: 1px solid rgba(255,255,255,.12);
      color: #fff; border-radius: 8px; padding: 9px 11px; font-size: 13px;
    }
    .ts-smart-dd {
      position: absolute; left: 0; right: 0; top: 100%; z-index: 99999;
      background: #0f172a; border: 1px solid rgba(255,255,255,.14);
      border-radius: 12px; margin-top: 6px; padding: 8px;
      box-shadow: 0 20px 50px rgba(0,0,0,.6); max-height: 420px; overflow-y: auto;
      font-family: system-ui,sans-serif; color: #f1f5f9;
    }
    .ts-smart-item {
      display: flex; gap: 10px; align-items: center; padding: 7px 8px;
      border-radius: 8px; text-decoration: none; color: #f8fafc;
    }
    .ts-smart-item:hover { background: #1e293b; }
    .ts-smart-item img { width: 38px; height: 52px; object-fit: cover; border-radius: 6px; background: #020617; flex-shrink: 0; }
    .ts-smart-meta { font-size: 11px; color: #94a3b8; margin-top: 2px; }
    .ts-smart-hint { font-size: 11px; color: #a5b4fc; padding: 4px 8px 6px; }
    .ts-chip {
      display: inline-block; background: #1e293b; color: #cbd5e1;
      padding: 4px 10px; border-radius: 999px; font-size: 11px;
      margin: 2px 4px 2px 0; cursor: pointer; border: none;
    }
    .ts-chip:hover { background: #334155; color: #fff; }
  `;
  document.head.appendChild(style);

  // ---- VIEW COUNTER & CONTINUE WATCHING ----
  const meta = getPageMeta();
  if ((isSeriesPage || isMoviePage || isEpisodePage) && meta.title) {
    // Send view count
    fetch("/api/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: path,
        type: isMoviePage ? "movie" : "series",
        title: meta.title
      })
    }).catch(() => {});

    // Save Continue Watching
    const cont = readLS(LS_CONTINUE, []).filter((x) => x.url !== path);
    cont.unshift({ ...meta, ts: Date.now() });
    writeLS(LS_CONTINUE, cont.slice(0, 20));
  }

  // ---- WATCHLIST HELPERS ----
  function isInWatchlist(url) {
    return readLS(LS_WATCHLIST, []).some((x) => x.url === url);
  }
  function toggleWatchlist(item) {
    let list = readLS(LS_WATCHLIST, []);
    if (list.some((x) => x.url === item.url)) {
      list = list.filter((x) => x.url !== item.url);
      writeLS(LS_WATCHLIST, list);
      toast("Removed from Watchlist");
      return false;
    } else {
      list.unshift({ ...item, ts: Date.now() });
      writeLS(LS_WATCHLIST, list.slice(0, 100));
      toast("Added to Watchlist ★");
      return true;
    }
  }

  // ---- FLOATING DOCK & MODAL ----
  const dock = document.createElement("div");
  dock.className = "ts-dock";

  if (isSeriesPage || isMoviePage) {
    const wlBtn = document.createElement("button");
    wlBtn.className = "ts-btn " + (isInWatchlist(path) ? "ts-btn-saved" : "ts-btn-primary");
    wlBtn.textContent = isInWatchlist(path) ? "✓ Saved" : "+ Watchlist";
    wlBtn.onclick = () => {
      const saved = toggleWatchlist(meta);
      wlBtn.className = "ts-btn " + (saved ? "ts-btn-saved" : "ts-btn-primary");
      wlBtn.textContent = saved ? "✓ Saved" : "+ Watchlist";
    };
    dock.appendChild(wlBtn);
  }

  if (isEpisodePage || isMoviePage) {
    const repBtn = document.createElement("button");
    repBtn.className = "ts-btn ts-btn-danger";
    repBtn.textContent = "⚠ Report";
    repBtn.onclick = () => openHub("report");
    dock.appendChild(repBtn);
  }

  const hubBtn = document.createElement("button");
  hubBtn.className = "ts-btn";
  hubBtn.textContent = "★ Library";
  hubBtn.onclick = () => openHub("continue");
  dock.appendChild(hubBtn);

  document.body.appendChild(dock);

  const modalBg = document.createElement("div");
  modalBg.className = "ts-modal-bg";
  modalBg.innerHTML = `
    <div class="ts-modal" role="dialog" aria-modal="true">
      <div class="ts-modal-hd">
        <h3>ToonStream Hub</h3>
        <button class="ts-close" id="tsCloseHub" aria-label="Close">&times;</button>
      </div>
      <div class="ts-tabs">
        <button class="ts-tab" data-tab="continue">▶ Continue</button>
        <button class="ts-tab" data-tab="watchlist">★ Watchlist</button>
        <button class="ts-tab" data-tab="trending">🔥 Trending</button>
        <button class="ts-tab" data-tab="request">📩 Request</button>
        ${(isEpisodePage || isMoviePage) ? `<button class="ts-tab" data-tab="report">⚠ Report Link</button>` : ""}
      </div>
      <div class="ts-modal-bd" id="tsHubBody"></div>
    </div>
  `;
  document.body.appendChild(modalBg);

  modalBg.addEventListener("click", (e) => {
    if (e.target === modalBg) closeHub();
  });
  modalBg.querySelector("#tsCloseHub").addEventListener("click", closeHub);

  function closeHub() {
    modalBg.classList.remove("open");
  }

  function renderCards(items, removableKey) {
    if (!items.length) {
      return `<p style="color:#94a3b8;font-size:13px;text-align:center;padding:24px 0;">Nothing here yet.</p>`;
    }
    return `<div class="ts-grid">${items
      .map(
        (i) => `
        <a class="ts-card" href="${esc(i.url)}">
          ${removableKey ? `<button class="ts-card-rm" data-rm="${esc(i.url)}" title="Remove">&times;</button>` : ""}
          <img src="${esc(i.poster || "/public/img/toonstream-no-image-found.png")}" loading="lazy" alt="${esc(i.title)}">
          <div class="ts-card-info">
            <p class="ts-card-title">${esc(i.title)}</p>
            <div class="ts-card-sub">${esc(i.type || "")}${i.views ? ` · ${i.views} views` : ""}</div>
          </div>
        </a>`
      )
      .join("")}</div>`;
  }

  async function switchTab(tab) {
    modalBg.querySelectorAll(".ts-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    const body = modalBg.querySelector("#tsHubBody");

    if (tab === "continue") {
      body.innerHTML = renderCards(readLS(LS_CONTINUE, []), LS_CONTINUE);
      bindRemove(body, LS_CONTINUE, "continue");
    } else if (tab === "watchlist") {
      body.innerHTML = renderCards(readLS(LS_WATCHLIST, []), LS_WATCHLIST);
      bindRemove(body, LS_WATCHLIST, "watchlist");
    } else if (tab === "trending") {
      body.innerHTML = `<p style="color:#94a3b8;font-size:13px;">Loading trending...</p>`;
      try {
        const res = await fetch("/api/trending?period=week&limit=12");
        const json = await res.json();
        body.innerHTML = renderCards(json.data || [], null);
      } catch {
        body.innerHTML = `<p style="color:#f87171;font-size:13px;">Failed to load trending.</p>`;
      }
    } else if (tab === "request") {
      body.innerHTML = `
        <form id="tsRequestForm">
          <div class="ts-field"><label>Anime / Movie Title *</label><input name="title" required placeholder="e.g. Solo Leveling Season 2"></div>
          <div class="ts-field"><label>Type</label><select name="type"><option value="series">Series</option><option value="movie">Movie</option></select></div>
          <div class="ts-field"><label>Preferred Language</label><input name="language" placeholder="Hindi / English / Japanese"></div>
          <div class="ts-field"><label>Note (optional)</label><textarea name="note" rows="3" placeholder="Any extra details..."></textarea></div>
          <button type="submit" class="ts-btn ts-btn-primary" style="border-radius:8px;width:100%;padding:11px;">Submit Request</button>
        </form>
      `;
      body.querySelector("#tsRequestForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const r = await fetch("/api/request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fd)
        });
        const j = await r.json();
        if (j.success) {
          toast("Request submitted! Thank you.");
          e.target.reset();
          closeHub();
        } else {
          toast(j.message || "Failed to submit", false);
        }
      });
    } else if (tab === "report") {
      body.innerHTML = `
        <form id="tsReportForm">
          <div class="ts-field"><label>Page</label><input value="${esc(meta.title)}" readonly></div>
          <div class="ts-field"><label>Server Name (optional)</label><input name="server" placeholder="e.g. Server 1 / Streamtape"></div>
          <div class="ts-field"><label>Issue *</label>
            <select name="reason">
              <option>Video not playing / Broken link</option>
              <option>Wrong audio / Missing Hindi</option>
              <option>Wrong episode</option>
              <option>Download link broken</option>
              <option>Subtitles issue</option>
            </select>
          </div>
          <button type="submit" class="ts-btn ts-btn-danger" style="border-radius:8px;width:100%;padding:11px;">Send Broken Link Report</button>
        </form>
      `;
      body.querySelector("#tsReportForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const r = await fetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...fd, title: meta.title, url: path })
        });
        const j = await r.json();
        if (j.success) {
          toast("Report sent to admin. Thanks!");
          closeHub();
        } else {
          toast(j.message || "Failed to send report", false);
        }
      });
    }
  }

  function bindRemove(body, key, tab) {
    body.querySelectorAll("[data-rm]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const url = btn.dataset.rm;
        writeLS(key, readLS(key, []).filter((x) => x.url !== url));
        switchTab(tab);
      });
    });
  }

  modalBg.querySelectorAll(".ts-tab").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });

  function openHub(tab) {
    modalBg.classList.add("open");
    switchTab(tab);
  }

  // ---- SMART SEARCH (Fuzzy + Recent + Popular Suggestions) ----
  const searchInput = document.getElementById("tr_live_search_h");
  const searchForm = document.getElementById("search");
  if (searchInput && searchForm) {
    searchForm.style.position = "relative";
    const dd = document.createElement("div");
    dd.className = "ts-smart-dd";
    dd.style.display = "none";
    searchForm.appendChild(dd);

    let timer = null;
    let lastReq = 0;

    function saveRecentSearch(q) {
      const clean = q.trim();
      if (clean.length < 2) return;
      const list = readLS(LS_RECENT_SEARCH, []).filter((x) => x.toLowerCase() !== clean.toLowerCase());
      list.unshift(clean);
      writeLS(LS_RECENT_SEARCH, list.slice(0, 6));
    }

    async function runSmartSearch(q) {
      const reqId = ++lastReq;
      try {
        const res = await fetch(`/api/smart-search?q=${encodeURIComponent(q)}&limit=8`);
        const data = await res.json();
        if (reqId !== lastReq) return;

        let html = "";
        const recents = readLS(LS_RECENT_SEARCH, []);
        if (!q.trim() && recents.length) {
          html += `<div class="ts-smart-hint">Recent Searches</div><div style="padding:0 8px 8px;">`;
          html += recents.map((r) => `<button type="button" class="ts-chip" data-q="${esc(r)}">${esc(r)}</button>`).join("");
          html += `</div>`;
        }

        if (data.didYouMean) {
          html += `<div class="ts-smart-hint">Showing smart match for: <strong>${esc(data.didYouMean)}</strong></div>`;
        } else if (data.fallback && data.results?.length) {
          html += `<div class="ts-smart-hint">Popular on ToonStream</div>`;
        } else if (data.fallback && data.suggestions?.length) {
          html += `<div class="ts-smart-hint">No exact matches for "${esc(q)}" — try these popular titles:</div>`;
        }

        const list = data.results?.length ? data.results : (data.suggestions || []);
        html += list
          .map(
            (item) => `
            <a class="ts-smart-item" href="${esc(item.url)}">
              <img src="${esc(item.poster)}" alt="${esc(item.title)}" loading="lazy">
              <div>
                <div style="font-size:13px;font-weight:600;">${esc(item.title)}</div>
                <div class="ts-smart-meta">${esc(item.type)}${item.year ? ` · ${esc(item.year)}` : ""}${item.rating ? ` · ★ ${item.rating}` : ""}</div>
              </div>
            </a>`
          )
          .join("");

        if (!html) {
          dd.style.display = "none";
          return;
        }
        dd.innerHTML = html;
        dd.style.display = "block";
        dd.querySelectorAll("[data-q]").forEach((btn) => {
          btn.addEventListener("click", () => {
            searchInput.value = btn.dataset.q;
            runSmartSearch(btn.dataset.q);
          });
        });
      } catch {
        dd.style.display = "none";
      }
    }

    searchInput.addEventListener("focus", () => {
      runSmartSearch(searchInput.value || "");
    });
    searchInput.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => runSmartSearch(searchInput.value || ""), 180);
    });
    searchForm.addEventListener("submit", () => {
      saveRecentSearch(searchInput.value || "");
    });
    document.addEventListener("click", (e) => {
      if (!searchForm.contains(e.target)) dd.style.display = "none";
    });
  }

  // ---- KEYBOARD SHORTCUTS ----
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeHub();
    } else if (
      e.key === "/" &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      document.getElementById("tr_live_search_h")?.focus();
    }
  });
})();
