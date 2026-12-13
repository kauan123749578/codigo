(() => {
  const body = document.body;
  const toggle = document.getElementById("nav-toggle");
  const drawer = document.getElementById("nav-drawer");
  const modal = document.getElementById("pay-modal");
  const planNameEl = document.getElementById("pay-plan-name");
  const planPriceEl = document.getElementById("pay-plan-price");
  const copyPixBtn = document.getElementById("copy-pix");
  const pixCode = document.getElementById("pay-pix-code");

  let billingCycle = "monthly";

  const planMeta = {
    starter: { label: "Starter", monthly: 49, yearly: 39 },
    pro: { label: "Zayon Pro", monthly: 97, yearly: 78 },
    agency: { label: "Agency", monthly: 197, yearly: 158 },
  };

  function formatPrice(value) {
    return String(value);
  }

  function applyBilling(cycle) {
    billingCycle = cycle;
    document.querySelectorAll(".lp-billing__btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.cycle === cycle);
    });
    document.querySelectorAll("[data-price-monthly]").forEach((el) => {
      const monthly = el.getAttribute("data-price-monthly");
      const yearly = el.getAttribute("data-price-yearly");
      el.textContent = formatPrice(cycle === "yearly" ? yearly : monthly);
    });
    document.querySelectorAll(".lp-plan__period").forEach((el) => {
      el.textContent = cycle === "yearly" ? "/mês (anual)" : "/mês";
    });
  }

  function openModal(planKey) {
    const meta = planMeta[planKey] || planMeta.pro;
    const price = billingCycle === "yearly" ? meta.yearly : meta.monthly;
    const suffix = billingCycle === "yearly" ? "/mês (cobrado anualmente)" : "/mês";
    if (planNameEl) planNameEl.textContent = meta.label;
    if (planPriceEl) planPriceEl.textContent = `R$ ${price}${suffix}`;
    if (!modal) return;
    modal.hidden = false;
    body.classList.add("lp-modal-open");
  }

  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    body.classList.remove("lp-modal-open");
  }

  if (toggle && drawer) {
    toggle.addEventListener("click", () => {
      const open = drawer.classList.toggle("is-open");
      drawer.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        drawer.classList.remove("is-open");
        drawer.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  document.querySelectorAll(".lp-billing__btn").forEach((btn) => {
    btn.addEventListener("click", () => applyBilling(btn.dataset.cycle || "monthly"));
  });

  document.querySelectorAll(".lp-plan-cta").forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn.dataset.plan || "pro"));
  });

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeModal);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  document.querySelectorAll(".lp-pay-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const pay = tab.dataset.pay;
      document.querySelectorAll(".lp-pay-tab").forEach((t) => {
        const on = t === tab;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      document.querySelectorAll(".lp-pay-pane").forEach((pane) => {
        const on = pane.dataset.pane === pay;
        pane.classList.toggle("is-active", on);
        pane.hidden = !on;
      });
    });
  });

  if (copyPixBtn && pixCode) {
    copyPixBtn.addEventListener("click", async () => {
      const text = pixCode.textContent || "";
      try {
        await navigator.clipboard.writeText(text);
        copyPixBtn.textContent = "Copiado";
        setTimeout(() => {
          copyPixBtn.textContent = "Copiar código";
        }, 1600);
      } catch (_) {
        copyPixBtn.textContent = "Não foi possível copiar";
      }
    });
  }

  applyBilling("monthly");
})();
