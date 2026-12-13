/* Landing ZayonFlow — preços/benefícios editáveis num só lugar */
(function () {
  const PLANS = [
    {
      id: "starter",
      name: "Starter",
      tagline: "Para quem está começando",
      monthly: "99,90",
      yearly: "79,92",
      cta: "Começar agora",
      href: "/billing/checkout?plan=starter&cycle=m",
      popular: false,
      benefits: [
        "Criador de contas",
        "Até 3 contas",
        "Agendamento básico",
      ],
    },
    {
      id: "pro",
      name: "Pro",
      tagline: "Para quem quer escalar",
      monthly: "169,90",
      yearly: "135,92",
      cta: "Assinar Pro",
      href: "/billing/checkout?plan=pro&cycle=m",
      popular: true,
      benefits: [
        "Criador de contas",
        "Contas ilimitadas",
        "Agendamento por time",
        "Automação inteligente",
        "Suporte prioritário",
      ],
    },
    {
      id: "agency",
      name: "Agency",
      tagline: "Para agências e equipes",
      monthly: "349,90",
      yearly: "279,92",
      cta: "Assinar Agency",
      href: "/billing/checkout?plan=agency&cycle=m",
      popular: false,
      benefits: [
        "Criador de contas",
        "Até 25 contas",
        "Múltiplas marcas",
        "IA avançada e insights",
      ],
    },
  ];

  const grid = document.getElementById("lp-plans-grid");
  const tog = document.getElementById("lp-billing");
  if (!grid || !tog) return;

  let cycle = "m"; // m | a

  function renderPlans() {
    grid.innerHTML = PLANS.map((p) => {
      const price = cycle === "a" ? p.yearly : p.monthly;
      const period = cycle === "a" ? "/mês no anual" : "/mês";
      const pop = p.popular ? " lp-plan--pop" : "";
      const tag = p.popular ? '<span class="lp-plan__tag">Mais popular</span>' : "";
      const benefits = p.benefits.map((b) => `<li>${b}</li>`).join("");
      const href = `/billing/checkout?plan=${encodeURIComponent(p.id)}&cycle=${cycle}`;
      return `
        <article class="lp-plan${pop}" data-plan="${p.id}">
          ${tag}
          <h3>${p.name}</h3>
          <p class="lp-plan__desc">${p.tagline}</p>
          <div class="lp-plan__price">
            <span class="lp-plan__currency">R$</span>
            <span class="lp-plan__value">${price}</span>
            <small>${period}</small>
          </div>
          <a class="lp-plan__btn" href="${href}">${p.cta}</a>
          <ul class="lp-plan__list">${benefits}</ul>
        </article>`;
    }).join("");
  }

  tog.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      tog.querySelectorAll("button").forEach((x) => x.classList.remove("is-on"));
      btn.classList.add("is-on");
      cycle = btn.getAttribute("data-k") || "m";
      renderPlans();
    });
  });

  renderPlans();

  /* estrelas de fundo */
  const sky = document.getElementById("lp-sky");
  if (sky) {
    const n = window.matchMedia("(max-width: 700px)").matches ? 60 : 110;
    for (let i = 0; i < n; i++) {
      const d = document.createElement("i");
      d.className = "lp-dot";
      const z = Math.random() * 2 + 0.6;
      d.style.cssText =
        "left:" + Math.random() * 100 + "%;top:" + Math.random() * 100 +
        "%;width:" + z + "px;height:" + z + "px;opacity:" + (Math.random() * 0.6 + 0.2) +
        ";animation-delay:" + Math.random() * 4 + "s;animation-duration:" + (3 + Math.random() * 4) + "s";
      sky.appendChild(d);
    }
  }

  /* menu mobile */
  const toggle = document.getElementById("lp-nav-toggle");
  const drawer = document.getElementById("lp-drawer");
  if (toggle && drawer) {
    toggle.addEventListener("click", () => {
      const open = drawer.hasAttribute("hidden") === false;
      if (open) {
        drawer.setAttribute("hidden", "");
        toggle.setAttribute("aria-expanded", "false");
      } else {
        drawer.removeAttribute("hidden");
        toggle.setAttribute("aria-expanded", "true");
      }
    });
    drawer.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        drawer.setAttribute("hidden", "");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // expõe PLANS se precisar editar no console
  window.ZAYON_LANDING_PLANS = PLANS;
})();
