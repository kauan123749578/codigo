(() => {
  const formatBRL = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

  function updateCheckout(form) {
    const input = form.elements.qty;
    const qty = input.valueAsNumber;
    const valid = input.validity.valid;
    const total = valid ? formatBRL.format(qty * Number(form.dataset.unitCents) / 100) : "—";
    form.querySelector("[data-extra-count]").textContent =
      valid ? (qty === 1 ? "1 conta extra" : `${qty} contas extras`) : "Informe a quantidade";
    form.querySelectorAll("[data-extra-total]").forEach((output) => {
      output.textContent = total;
    });
    form.querySelector('[data-step="-1"]').disabled = qty <= Number(input.min);
    form.querySelector('[data-step="1"]').disabled = qty >= Number(input.max);
  }

  document.addEventListener("input", (event) => {
    if (event.target.matches(".bx-form input[name=qty]")) {
      updateCheckout(event.target.form);
    }
  });

  document.addEventListener("click", (event) => {
    const button = event.target.closest(".bx-form button[data-qty], .bx-form button[data-step]");
    if (!button) return;
    const form = button.form;
    const input = form.elements.qty;
    const minimum = Number(input.min);
    const current = Number.isFinite(input.valueAsNumber) ? Math.trunc(input.valueAsNumber) : minimum;
    const next = button.dataset.qty ? Number(button.dataset.qty) : current + Number(button.dataset.step);
    input.value = Math.min(Number(input.max), Math.max(minimum, next));
    updateCheckout(form);
  });

  function syncCheckout() {
    const form = document.querySelector(".bx-form");
    if (form) updateCheckout(form);
  }
  document.addEventListener("ib:page", syncCheckout);
  window.addEventListener("pageshow", syncCheckout);
  syncCheckout();
})();
