const messages = {
  protected: "Você não tem permissão para alterar esta conta.",
  last_admin: "Não é possível remover o último administrador.",
  owner_admin: "O dono da plataforma não pode perder o acesso administrativo.",
  limit_invalid: "Informe um número válido para o limite.",
  plan_invalid: "Escolha um plano válido.",
  plan_owner: "O dono da plataforma já tem acesso ilimitado.",
  view_as_inactive: "A visualização está indisponível para usuários inativos.",
  view_as_forbidden: "Você não tem permissão para visualizar esta conta.",
  activation_not_pending: "O usuário já configurou a senha.",
  activation_no_email: "O usuário não tem e-mail cadastrado.",
  email_not_configured: "O envio de e-mail não está configurado.",
  activation_send_failed: "O e-mail de ativação não pôde ser enviado.",
};

function updateIcons() {
  window.lucide?.createIcons();
}

async function fragment(url, signal) {
  const response = await fetch(url, { signal });
  if (response.status === 404) throw new Error("Usuário não encontrado ou indisponível para sua conta.");
  if (response.status === 403) throw new Error("Você não tem permissão para consultar este usuário.");
  if (!response.ok || response.redirected) throw new Error("Não foi possível carregar os dados. Verifique sua sessão e tente novamente.");
  return response.text();
}

export function openAdminManage(trigger) {
  const root = trigger.closest(".admin-ops");
  const dialog = root?.querySelector("#admin-manage-dialog");
  if (!dialog || !root.isConnected || dialog.open) return;
  const confirmDialog = root.querySelector("#admin-manage-confirm");
  const content = dialog.querySelector("[data-aum-content]");
  const feedback = dialog.querySelector("[data-aum-feedback]");
  const save = dialog.querySelector("[data-aum-save]");
  const footerClose = dialog.querySelector("[data-aum-footer] [data-aum-close]");
  const userId = trigger.dataset.adminManage;
  const path = `/admin/users/${encodeURIComponent(userId)}/manage`;
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const initial = new Map();
  let active = "general";
  let busy = false;

  const notify = (text, error = false) => {
    feedback.textContent = text;
    feedback.hidden = !text;
    feedback.toggleAttribute("data-error", error);
  };
  const formValue = (form) => new URLSearchParams(new FormData(form)).toString();
  const changed = (form) => initial.has(form) && initial.get(form) !== formValue(form);
  const hasChanges = (except) => [...initial.keys()].some(form => form !== except && changed(form));

  function footer() {
    const general = content.querySelector("#aum-general-form");
    save.hidden = active !== "general" || !general;
    save.disabled = busy || !general || !changed(general);
    footerClose.textContent = active === "general" && general ? "Cancelar" : "Fechar";
  }

  function ask(text) {
    if (confirmDialog.open) return Promise.resolve(false);
    confirmDialog.querySelector("[data-aum-confirm-text]").textContent = text;
    confirmDialog.returnValue = "";
    confirmDialog.showModal();
    return new Promise(resolve => {
      confirmDialog.addEventListener("close", () => resolve(confirmDialog.returnValue === "confirm"), { once: true });
    });
  }

  async function requestClose() {
    if (busy) return;
    if (hasChanges() && !await ask("Descartar as alterações não salvas?")) return;
    dialog.close();
  }

  async function loadAccounts(panel) {
    if (panel.dataset.state) return;
    panel.dataset.state = "loading";
    panel.textContent = "Carregando contas Instagram…";
    try {
      panel.innerHTML = await fragment(path + "?section=accounts", signal);
      panel.dataset.state = "loaded";
      updateIcons();
    } catch (error) {
      if (signal.aborted) return;
      panel.textContent = error.message;
      delete panel.dataset.state;
    }
  }

  function selectTab(tab, focus = false, resetScroll = true) {
    active = tab.dataset.aumTab;
    content.querySelectorAll("[data-aum-tab]").forEach(button => {
      const selected = button === tab;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      content.querySelector("#" + button.getAttribute("aria-controls")).hidden = !selected;
    });
    if (focus) tab.focus();
    if (resetScroll) content.scrollTop = 0;
    footer();
    if (active === "accounts") loadAccounts(content.querySelector("[data-aum-accounts]"));
  }

  async function loadUser() {
    content.innerHTML = await fragment(path, signal);
    initial.clear();
    content.querySelectorAll("#aum-general-form, #aum-panel-plan form").forEach(form => initial.set(form, formValue(form)));
    updateIcons();
    const tab = content.querySelector(`[data-aum-tab="${active}"]`);
    if (tab) selectTab(tab, false, false);
  }

  async function refreshAdmin() {
    const response = await fetch(location.pathname + location.search, { headers: { "X-Partial": "1" }, signal });
    if (!response.ok || response.redirected) throw new Error("Não foi possível atualizar a lista de usuários.");
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    const scroller = document.getElementById("app-content");
    const top = scroller.scrollTop;
    const results = root.querySelector(".ad-table-wrap");
    const left = results?.scrollLeft || 0;
    const selectors = [".ad-kpis", ".ad-operation", ".ad-users"];
    if (selectors.some(selector => !page.querySelector(selector))) throw new Error("A lista de usuários não retornou dados.");
    selectors.forEach(selector => root.querySelector(selector).replaceWith(page.querySelector(selector)));
    scroller.scrollTop = top;
    root.querySelector(".ad-table-wrap").scrollLeft = left;
    updateIcons();
  }

  function confirmationFor(form) {
    if (form.hasAttribute("data-confirm-plan")) {
      const plan = form.elements.plan_id;
      const period = plan.value === "free" ? "" : ` por ${form.elements.cycle.selectedOptions[0].textContent}`;
      return `Aplicar o plano ${plan.selectedOptions[0].textContent}${period} para este usuário?`;
    }
    if (form.id === "aum-general-form") {
      return form.elements.active.value === "true" ? "Reativar esta conta?" : "Desativar o acesso deste usuário?";
    }
    return form.dataset.confirm || "";
  }

  dialog.addEventListener("click", event => {
    if (event.target.closest("[data-aum-close]")) requestClose();
    const tab = event.target.closest("[data-aum-tab]");
    if (tab && !busy) selectTab(tab);
  }, { signal });
  dialog.addEventListener("keydown", event => {
    const tab = event.target.closest("[data-aum-tab]");
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!tab || busy || !keys.includes(event.key)) return;
    const tabs = [...content.querySelectorAll("[data-aum-tab]")];
    const index = tabs.indexOf(tab);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 :
      (index + (event.key === "ArrowLeft" ? -1 : 1) + tabs.length) % tabs.length;
    event.preventDefault();
    selectTab(tabs[next], true);
  }, { signal });
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    requestClose();
  }, { signal });
  dialog.addEventListener("close", () => {
    if (confirmDialog.open) confirmDialog.close();
    lifecycle.abort();
    content.replaceChildren();
    const button = root.querySelector(`[data-admin-manage="${userId}"]`);
    (button || root.querySelector('.ad-search input'))?.focus({ preventScroll: true });
  }, { once: true, signal });
  dialog.addEventListener("change", event => {
    const input = event.target;
    if (input.name === "unlimited") input.form.elements.account_limit.disabled = input.checked;
    if (input.name === "plan_id") input.form.elements.cycle.disabled = input.value === "free";
    footer();
  }, { signal });
  dialog.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.target;
    if (busy || (form.id === "aum-general-form" && !changed(form))) return;
    busy = true;
    const button = event.submitter;
    if (button) button.disabled = true;
    footer();
    let saved = false;
    try {
      let confirmation = confirmationFor(form);
      if (hasChanges(form)) confirmation = [confirmation, "As alterações não salvas em outras abas serão descartadas."].filter(Boolean).join(" ");
      if (confirmation && !await ask(confirmation)) return;
      notify("Salvando…");
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "X-Partial": "1" },
        body: new URLSearchParams(new FormData(form)),
        signal,
      });
      if (!response.ok) {
        throw new Error(response.status === 403 ? "Operação não autorizada. Verifique suas permissões ou sua sessão." : "O servidor não confirmou a operação.");
      }
      const result = new URL(response.url);
      if (result.searchParams.has("error")) throw new Error(messages[result.searchParams.get("error")] || "O servidor recusou a operação.");
      if (form.hasAttribute("data-navigate") && result.pathname === "/dashboard") {
        window.location.assign(result.href);
        return;
      }
      const resultCode = result.searchParams.get("ok");
      if (result.pathname !== "/admin" || !resultCode) throw new Error("O servidor não confirmou a operação.");
      saved = true;
      if (resultCode === "deleted") {
        await refreshAdmin();
        const notice = root.querySelector("[data-aum-table-feedback]");
        notice.textContent = "Usuário excluído.";
        notice.classList.remove("alert-error");
        notice.classList.add("alert-ok");
        notice.hidden = false;
        dialog.close();
        return;
      }
      const scroll = content.scrollTop;
      await Promise.all([refreshAdmin(), loadUser()]);
      content.scrollTop = scroll;
      const tab = content.querySelector(`[data-aum-tab="${active}"]`);
      tab?.focus({ preventScroll: true });
      notify("Alterações salvas.");
    } catch (error) {
      if (!signal.aborted) {
        notify(saved ? "Operação concluída. A atualização do painel falhou; recarregue para ver os dados." : error.message, true);
      }
    } finally {
      busy = false;
      if (button) button.disabled = false;
      footer();
    }
  }, { signal });

  content.textContent = "Carregando informações…";
  notify("");
  footer();
  dialog.showModal();
  loadUser().catch(error => {
    if (!signal.aborted) {
      content.replaceChildren();
      notify(error.message, true);
    }
  });
}
