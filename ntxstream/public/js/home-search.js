document.addEventListener("DOMContentLoaded", () => {

  /* =========================
     ELEMENTS
  ========================= */
  const input  = document.getElementById("tr_live_search");
  const box    = document.getElementById("res-sj");
  const form   = document.getElementById("form-shs");
  const icon   = document.getElementById("sl-home"); // 🔥 search icon

  if (!input || !box || !form || !icon) return;

  let timer = null;

  /* =========================
     HELPERS
  ========================= */
  function showLoading() {
    // change icon → spinner
    icon.className = "fas fa-spinner fa-pulse";

    // show loading in dropdown
    box.innerHTML = `
      <li class="title">Searching…</li>
      <li class="loading tac">
        <i class="fas fa-spinner fa-pulse"></i>
      </li>
    `;
    box.classList.add("on");
  }

  function hideLoading() {
    // restore icon
    icon.className = "fa-search";
  }

  function clearResults() {
    hideLoading();
    box.classList.remove("on");
    box.innerHTML = "";
  }

  /* =========================
     PREVENT FORM SUBMIT
  ========================= */
  form.addEventListener("submit", e => e.preventDefault());

  /* =========================
     STOP CLICK BUBBLE
  ========================= */
  box.addEventListener("click", e => e.stopPropagation());

  /* =========================
     CLOSE ON OUTSIDE CLICK
  ========================= */
  document.addEventListener("click", e => {
    if (!form.contains(e.target)) {
      clearResults();
    }
  });

  /* =========================
     INPUT HANDLER
  ========================= */
  input.addEventListener("input", () => {
    const q = input.value.trim();
    clearTimeout(timer);

    if (q.length < 2) {
      clearResults();
      return;
    }

    timer = setTimeout(async () => {
      showLoading();

      try {
        const res = await fetch(`/search/all?q=${encodeURIComponent(q)}`);
        const json = await res.json();

        hideLoading();

        if (!Array.isArray(json.data) || json.data.length === 0) {
          clearResults();
          return;
        }

        box.innerHTML = `
          <li class="title">Results</li>

          ${json.data.map(item => `
            <li class="fa-play-circle">
              <a href="${item.url}">
                <span class="type-${item.type}">
                  ${item.type}
                </span>
                ${item.title}
              </a>
            </li>
          `).join("")}

          <li>
            <a class="btn sm rnd"
               href="/s?q=${encodeURIComponent(q)}">
              More results
            </a>
          </li>
        `;

        box.classList.add("on");

      } catch (err) {
        console.error(err);
        clearResults();
      }
    }, 250);
  });

});