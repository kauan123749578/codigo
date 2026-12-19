(() => {
  "use strict";

  const POLL_MS = 2000;
  const initial = JSON.parse(document.getElementById("initial-data").textContent);

  const state = {
    stats: initial.stats,
    services: initial.services,
    service: initial.services.find((s) => s.code === "ig") || initial.services[0] || null,
    order: initial.order,
    monitoring: true,
    polling: false,
    lastCode: initial.order?.codes?.[0]?.code ?? null,
    deposit: null,
    pixAmount: 2000,
  };

  const $ = (id) => document.getElementById(id);
  const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const brl = (cents) => brlFmt.format(cents / 100).replace(/\u00a0/g, " ");
  const pad = (n) => String(n).padStart(2, "0");
  const fmtDateTime = (iso) => {
    const d = new Date(iso);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const fmtTime = (iso) => {
    const d = new Date(iso);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  const escapeHtml = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(typeof data.detail === "string" ? data.detail : "Algo deu errado. Tente novamente.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(message, kind = "") {
    const el = $("toast");
    el.textContent = message;
    el.className = `toast ${kind ? `is-${kind}` : ""}`;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2600);
  }

  /* ---------- Copiar ---------- */
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }
  }

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy]");
    if (!btn || btn.disabled) return;
    const text = $(btn.dataset.copy)?.textContent.trim();
    if (!text) return;
    const ok = await copyText(text);
    if (!ok) return toast("Não foi possível copiar.", "error");
    const original = btn.dataset.label || btn.textContent;
    btn.dataset.label = original;
    btn.textContent = "Copiado!";
    btn.classList.add("is-copied");
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.textContent = original;
      btn.classList.remove("is-copied");
    }, 1600);
  });

  /* ---------- Render ---------- */
  function renderStats(stats) {
    state.stats = stats;
    $("balance-pill").textContent = brl(stats.balance_cents);
    $("kpi-balance").textContent = brl(stats.balance_cents);
    $("kpi-orders").textContent = stats.orders;
    $("kpi-codes").textContent = stats.codes_today;
    $("kpi-waiting").textContent = stats.waiting;
  }

  const INSTA_SVG = '<svg><use href="#i-insta"/></svg>';
  function serviceIcon(el, code, name) {
    el.className = el.className.replace(/\bsvc-(?!icon)[a-z]+\b/g, "").trim() + ` svc-${code}`;
    el.innerHTML = code === "ig" ? INSTA_SVG : escapeHtml(name.charAt(0));
  }

  function renderService() {
    const s = state.service;
    if (!s) return;
    $("service-label").textContent = `Gmail OTP — ${s.name}`;
    serviceIcon($("service-icon"), s.code, s.name);
    $("order-total").textContent = brl(s.price_cents);
    $("buy-label").textContent = `Comprar por ${brl(s.price_cents)}`;
    renderServiceList();
  }

  function renderServiceList() {
    $("service-list").innerHTML = state.services
      .map((s) => {
        const icon = s.code === "ig" ? INSTA_SVG : escapeHtml(s.name.charAt(0));
        const selected = state.service && s.code === state.service.code;
        return `<li class="dropdown__item" role="option" tabindex="-1" data-code="${escapeHtml(s.code)}" aria-selected="${selected}">
          <span class="svc-icon svc-${escapeHtml(s.code)}">${icon}</span>
          <span>Gmail OTP — ${escapeHtml(s.name)}</span>
          <span class="price">${brl(s.price_cents)}</span>
        </li>`;
      })
      .join("");
  }

  function renderOrder(order) {
    state.order = order;
    const has = Boolean(order);
    $("order-body").hidden = !has;
    $("order-empty").hidden = has;

    const last = order?.codes?.[0] ?? null;
    const received = order?.status === "completed" && last;

    $("order-badges").innerHTML = has
      ? `<span class="badge badge--green"><i class="dot"></i>ATIVO</span>` +
        (received
          ? `<span class="badge badge--green">CÓDIGO RECEBIDO</span>`
          : `<span class="badge badge--amber">AGUARDANDO</span>`)
      : "";

    if (has) {
      serviceIcon($("order-icon"), order.service_code, order.service_name);
      $("order-service").textContent = `(${order.service_name} OTP)`;
      $("order-email").textContent = order.email;
      $("order-id").textContent = order.id;
      $("order-created").textContent = fmtDateTime(order.created_at);
      $("order-price").textContent = brl(order.price_cents);
    }

    const codeBox = $("code-box");
    $("otp-code").textContent = last ? last.code : "——————";
    $("copy-code").disabled = !last;
    codeBox.classList.toggle("is-live", Boolean(last));
    $("otp-hint").textContent = last
      ? "Código recebido. Pode copiar e colar no app."
      : has
        ? "Aguardando o código chegar…"
        : "Compre um Gmail para começar a monitorar.";

    const codes = order?.codes ?? [];
    $("history-count").textContent = codes.length;
    $("history-list").innerHTML = codes
      .map((c) => `<li>${escapeHtml(c.code)} às ${fmtTime(c.received_at)} - Sucesso</li>`)
      .join("");

    if (last && last.code !== state.lastCode) {
      state.lastCode = last.code;
      codeBox.classList.remove("is-new");
      void codeBox.offsetWidth;
      codeBox.classList.add("is-new");
      pushNotification(last.code, order.service_name, last.received_at);
      toast(`Código ${last.code} recebido!`, "success");
    }
  }

  function pushNotification(code, service, iso) {
    const list = $("notif-list");
    list.querySelector(".muted")?.remove();
    const li = document.createElement("li");
    li.innerHTML = `<strong>${escapeHtml(code)}</strong> recebido · ${escapeHtml(service)}<span>${fmtTime(iso)}</span>`;
    list.prepend(li);
    $("bell-dot").hidden = false;
  }

  /* ---------- Select de serviço ---------- */
  const selectBtn = $("service-btn");
  const selectList = $("service-list");

  function openSelect(open) {
    selectList.hidden = !open;
    selectBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      const current = selectList.querySelector('[aria-selected="true"]') || selectList.firstElementChild;
      current?.classList.add("is-focus");
      current?.scrollIntoView({ block: "nearest" });
    }
  }

  function chooseService(code) {
    const s = state.services.find((x) => x.code === code);
    if (!s) return;
    state.service = s;
    $("buy-error").hidden = true;
    renderService();
    openSelect(false);
    selectBtn.focus();
  }

  selectBtn.addEventListener("click", () => openSelect(selectList.hidden));
  selectList.addEventListener("click", (e) => {
    const item = e.target.closest("[data-code]");
    if (item) chooseService(item.dataset.code);
  });
  selectBtn.addEventListener("keydown", (e) => {
    if (!["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) return;
    e.preventDefault();
    if (selectList.hidden) return openSelect(true);
    const items = [...selectList.children];
    const idx = items.findIndex((i) => i.classList.contains("is-focus"));
    if (e.key === "Enter" || e.key === " ") {
      if (idx >= 0) chooseService(items[idx].dataset.code);
      return;
    }
    const next = items[(idx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length];
    items.forEach((i) => i.classList.remove("is-focus"));
    next.classList.add("is-focus");
    next.scrollIntoView({ block: "nearest" });
  });

  /* ---------- Comprar ---------- */
  $("buy-btn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    if (!state.service) return;
    $("buy-error").hidden = true;
    btn.classList.add("is-loading");
    try {
      const data = await api("/api/order", { method: "POST", body: { service_code: state.service.code } });
      renderStats(data.stats);
      renderOrder(data.order);
      setMonitoring(true);
      toast("Pedido criado! Aguardando o código…", "success");
      if (window.matchMedia("(max-width: 900px)").matches) {
        $("active-card").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (err) {
      $("buy-error").textContent = err.message;
      $("buy-error").hidden = false;
      if (err.status === 402) openPix();
    } finally {
      btn.classList.remove("is-loading");
    }
  });

  /* ---------- Monitor / polling ---------- */
  async function checkOtp({ manual = false } = {}) {
    if (!state.order || state.polling) return;
    state.polling = true;
    try {
      const data = await api(`/api/otp/check?order_id=${encodeURIComponent(state.order.id)}`);
      renderStats(data.stats);
      renderOrder(data.order);
      if (manual && data.order.status !== "completed") toast("Ainda sem código. Continuamos monitorando.");
    } catch (err) {
      if (manual) toast(err.message, "error");
    } finally {
      state.polling = false;
    }
  }

  let pollTimer = null;
  function setMonitoring(on) {
    state.monitoring = on;
    const sw = $("monitor-toggle");
    sw.classList.toggle("is-on", on);
    sw.setAttribute("aria-checked", String(on));
    $("monitor-dot").classList.toggle("is-off", !on);
    clearInterval(pollTimer);
    pollTimer = on ? setInterval(() => !document.hidden && checkOtp(), POLL_MS) : null;
  }

  $("monitor-toggle").addEventListener("click", () => {
    setMonitoring(!state.monitoring);
    toast(state.monitoring ? "Monitoramento automático ligado." : "Monitoramento automático pausado.");
  });

  $("check-now").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    if (!state.order) return toast("Nenhum pedido para consultar.");
    btn.classList.add("is-loading");
    await checkOtp({ manual: true });
    btn.classList.remove("is-loading");
  });

  /* ---------- Busca ---------- */
  const searchInput = $("search-input");
  const searchResults = $("search-results");
  let searchTimer;
  let searchHits = [];

  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    if (q.length < 2) {
      searchResults.hidden = true;
      return;
    }
    searchTimer = setTimeout(async () => {
      try {
        const { results } = await api(`/api/search?q=${encodeURIComponent(q)}`);
        searchHits = results;
        searchResults.innerHTML = results.length
          ? results
              .map(
                (o, i) => `<button type="button" class="dropdown__item" data-hit="${i}">
                  <span class="svc-icon svc-${escapeHtml(o.service_code)}">${o.service_code === "ig" ? INSTA_SVG : escapeHtml(o.service_name.charAt(0))}</span>
                  <span class="result__main"><b>${escapeHtml(o.service_name)} · ${escapeHtml(o.id)}</b><code>${escapeHtml(o.email)}</code></span>
                  ${o.codes[0] ? `<span class="result__code">${escapeHtml(o.codes[0].code)}</span>` : ""}
                </button>`
              )
              .join("")
          : `<p class="dropdown__empty">Nada encontrado para “${escapeHtml(q)}”.</p>`;
        searchResults.hidden = false;
      } catch {
        searchResults.hidden = true;
      }
    }, 250);
  });

  searchResults.addEventListener("click", (e) => {
    const hit = e.target.closest("[data-hit]");
    if (!hit) return;
    const order = searchHits[Number(hit.dataset.hit)];
    state.lastCode = order.codes?.[0]?.code ?? null;
    renderOrder(order);
    searchResults.hidden = true;
    searchInput.value = "";
    $("active-card").scrollIntoView({ behavior: "smooth", block: "center" });
    flash("active-card");
  });

  /* ---------- Menus ---------- */
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-menu]");
    document.querySelectorAll(".topbar .dropdown").forEach((menu) => {
      const isTarget = trigger && menu.id === trigger.dataset.menu;
      if (isTarget) {
        menu.hidden = !menu.hidden;
        trigger.setAttribute("aria-expanded", String(!menu.hidden));
        if (menu.id === "notif-menu") $("bell-dot").hidden = true;
      } else if (!menu.contains(e.target) && !(menu.id === "search-results" && e.target === searchInput)) {
        menu.hidden = true;
      }
    });
    if (!trigger) document.querySelectorAll("[data-menu]").forEach((t) => t.setAttribute("aria-expanded", "false"));
    if (!e.target.closest("#service-select")) openSelect(false);
  });

  /* ---------- Ações gerais ---------- */
  function flash(id) {
    const el = $(id);
    el.classList.remove("is-flash");
    void el.offsetWidth;
    el.classList.add("is-flash");
    setTimeout(() => el.classList.remove("is-flash"), 1600);
  }

  document.addEventListener("click", (e) => {
    const actionEl = e.target.closest("[data-action]");
    const scrollEl = e.target.closest("[data-scroll]");
    if (scrollEl) {
      $(scrollEl.dataset.scroll).scrollIntoView({ behavior: "smooth", block: "center" });
      flash(scrollEl.dataset.scroll);
    }
    if (!actionEl) return;
    if (actionEl.tagName === "A") e.preventDefault();
    switch (actionEl.dataset.action) {
      case "open-pix":
        openPix();
        break;
      case "close-pix":
        closePix();
        break;
      case "toggle-sidebar":
        document.body.classList.toggle("sidebar-open");
        break;
      case "new-order":
        $("order-card").scrollIntoView({ behavior: "smooth", block: "center" });
        flash("order-card");
        setTimeout(() => openSelect(true), 250);
        break;
      case "focus-search":
        searchInput.focus();
        break;
    }
  });

  /* ---------- Modal PIX ---------- */
  const modal = $("pix-modal");
  let lastFocus = null;

  function showStep(step) {
    modal.querySelectorAll(".pix-step").forEach((el) => (el.hidden = el.dataset.step !== step));
  }

  function openPix() {
    lastFocus = document.activeElement;
    state.deposit = null;
    $("pix-error").hidden = true;
    showStep("amount");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(() => $("pix-amount").focus(), 50);
  }

  function closePix() {
    modal.hidden = true;
    document.body.style.overflow = "";
    lastFocus?.focus?.();
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!modal.hidden) closePix();
    openSelect(false);
    searchResults.hidden = true;
    document.body.classList.remove("sidebar-open");
  });

  $("pix-chips").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-amount]");
    if (!chip) return;
    state.pixAmount = Number(chip.dataset.amount);
    $("pix-amount").value = state.pixAmount / 100;
    $("pix-chips").querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c === chip));
  });

  $("pix-amount").addEventListener("input", (e) => {
    state.pixAmount = Math.round(Number(e.target.value.replace(",", ".")) * 100) || 0;
    $("pix-chips")
      .querySelectorAll(".chip")
      .forEach((c) => c.classList.toggle("is-active", Number(c.dataset.amount) === state.pixAmount));
  });

  $("pix-generate").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const err = $("pix-error");
    if (state.pixAmount < 500 || state.pixAmount > 500000) {
      err.textContent = "Escolha um valor entre R$ 5 e R$ 5.000.";
      err.hidden = false;
      return;
    }
    err.hidden = true;
    btn.classList.add("is-loading");
    try {
      state.deposit = await api("/api/deposit", { method: "POST", body: { amount_cents: state.pixAmount } });
      $("pix-code").textContent = state.deposit.pix_code;
      $("pix-amount-label").textContent = brl(state.deposit.amount_cents);
      drawQr($("pix-qr"), state.deposit.pix_code);
      showStep("pay");
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally {
      btn.classList.remove("is-loading");
    }
  });

  $("pix-confirm").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    if (!state.deposit) return;
    btn.classList.add("is-loading");
    try {
      const data = await api(`/api/deposit/${state.deposit.id}/confirm`, { method: "POST" });
      renderStats(data.stats);
      $("pix-done-label").textContent = `${brl(data.deposit.amount_cents)} adicionados ao saldo!`;
      showStep("done");
      $("buy-error").hidden = true;
    } catch (ex) {
      toast(ex.message, "error");
    } finally {
      btn.classList.remove("is-loading");
    }
  });

  /** Desenha um QR ilustrativo e determinístico a partir do código PIX (simulação). */
  function drawQr(canvas, text) {
    const n = 29;
    const ctx = canvas.getContext("2d");
    const cell = canvas.width / n;
    let seed = 0;
    for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000";
    const inFinder = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => x >= fx - 1 && x <= fx + 7 && y >= fy - 1 && y <= fy + 7);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!inFinder(x, y) && rand() > 0.52) ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
      }
    }
    for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      ctx.fillRect(fx * cell, fy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = "#fff";
      ctx.fillRect((fx + 1) * cell, (fy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = "#000";
      ctx.fillRect((fx + 2) * cell, (fy + 2) * cell, 3 * cell, 3 * cell);
    }
  }

  /* ---------- Init ---------- */
  renderService();
  renderOrder(state.order);
  renderStats(state.stats);
  $("bell-dot").hidden = !state.order?.codes?.length;
  setMonitoring(true);
})();
