document.addEventListener("DOMContentLoaded", () => {

  const input = document.getElementById("tr_live_search_h");
  const box   = document.getElementById("res-sj_h");
  const form  = document.getElementById("search");
  const icon  = document.getElementById("sl_home_h");

  if (!input || !box || !form || !icon) return;

  let timer = null;

  /* prevent form submit */
  form.addEventListener("submit", e => e.preventDefault());

  /* close on outside click */
  document.addEventListener("click", e => {
    if (!form.contains(e.target)) {
      box.style.display = "none";
      box.innerHTML = "";
      icon.className = "fas fa-search";
    }
  });

  /* stop click inside dropdown */
  box.addEventListener("click", e => e.stopPropagation());

  function showLoading() {
    icon.className = "fas fa-spinner fa-pulse";
    box.innerHTML = `
      <li class="title">Searching…</li>
      <li class="loading tac">
        <i class="fas fa-spinner fa-pulse"></i>
      </li>
    `;
    box.style.display = "block";
  }

  function showResults(data, q) {
    icon.className = "fas fa-search";
    box.innerHTML = `
      <li class="title">Results</li>
      ${data.map(item => `
        <li class="fa-play-circle">
          <a href="${item.url}">
            <span class="type-${item.type}">${item.type}</span>
            ${item.title}
          </a>
        </li>
      `).join("")}
      <li>
        <a class="btn sm rnd" href="/s?q=${encodeURIComponent(q)}">
          More results
        </a>
      </li>
    `;
    box.style.display = "block";
  }

  input.addEventListener("input", () => {
    const q = input.value.trim();
    clearTimeout(timer);

    if (q.length < 2) {
      box.style.display = "none";
      box.innerHTML = "";
      icon.className = "fas fa-search";
      return;
    }

    timer = setTimeout(async () => {
      showLoading();

      try {
        const res = await fetch(`/search/all?q=${encodeURIComponent(q)}`);
        const json = await res.json();

        if (!Array.isArray(json.data) || json.data.length === 0) {
          box.style.display = "none";
          icon.className = "fas fa-search";
          return;
        }

        showResults(json.data, q);

      } catch (err) {
        console.error(err);
        box.style.display = "none";
        icon.className = "fas fa-search";
      }
    }, 300);
  });

});