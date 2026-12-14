/* Landing ZayonFlow — preços/benefícios editáveis num só lugar */
(function () {
  const PLANS = [
    {
      id: "free",
      name: "Free",
      tagline: "Zayonflow Free",
      monthly: "0",
      yearly: "0",
      cta: "Começar grátis",
      popular: false,
      free: true,
      benefits: [
        "7 dias grátis",
        "Até 3 contas Instagram",
        "Publicações em várias contas",
        "Agendamento de publicações",
        "Métricas de desempenho",
      ],
    },
    {
      id: "pro",
      name: "Pro",
      tagline: "Zayonflow Pro",
      monthly: "99,90",
      yearly: "79,92",
      cta: "Assinar Pro",
      popular: false,
      benefits: [
        "20 contas Instagram",
        "1.000 publicações por dia",
        "Publicações em várias contas",
        "Agendamento de publicações",
        "Métricas de desempenho",
      ],
    },
    {
      id: "master",
      name: "Master",
      tagline: "Zayonflow Master",
      monthly: "169,90",
      yearly: "135,92",
      cta: "Assinar Master",
      popular: true,
      benefits: [
        "50 contas Instagram",
        "2.000 publicações por dia",
        "Publicações em várias contas",
        "Agendamento de publicações",
        "Métricas de desempenho",
      ],
    },
    {
      id: "creator",
      name: "Creator",
      tagline: "Zayonflow Creator",
      monthly: "349,90",
      yearly: "279,92",
      cta: "Assinar Creator",
      popular: false,
      benefits: [
        "150 contas Instagram",
        "4.000 publicações por dia",
        "Publicações em várias contas",
        "Agendamento de publicações",
        "Métricas de desempenho",
        "Criador de contas Instagram",
      ],
    },
  ];

  /* estrelas de fundo — sempre, mesmo se planos falharem */
  const sky = document.getElementById("lp-sky");
  if (sky && !sky.childElementCount) {
    const n = window.matchMedia("(max-width: 700px)").matches ? 80 : 140;
    for (let i = 0; i < n; i++) {
      const d = document.createElement("i");
      d.className = "lp-dot";
      const size = 1 + Math.random() * 2.2;
      d.style.width = size + "px";
      d.style.height = size + "px";
      d.style.left = Math.random() * 100 + "%";
      d.style.top = Math.random() * 100 + "%";
      d.style.animationDelay = Math.random() * 5 + "s";
      d.style.animationDuration = 3 + Math.random() * 4 + "s";
      d.style.opacity = String(0.2 + Math.random() * 0.65);
      sky.appendChild(d);
    }
  }

  const grid = document.getElementById("lp-plans-grid");
  const tog = document.getElementById("lp-billing");
  if (!grid || !tog) return;

  let cycle = "m"; // m | a

  function renderPlans() {
    grid.innerHTML = PLANS.map((p) => {
      const isFree = !!p.free;
      const price = isFree ? "0" : cycle === "a" ? p.yearly : p.monthly;
      const period = isFree ? "· 7 dias" : cycle === "a" ? "/mês no anual" : "/mês";
      const pop = p.popular ? " lp-plan--pop" : "";
      const tag = p.popular
        ? '<span class="lp-plan__tag">Mais popular</span>'
        : isFree
          ? '<span class="lp-plan__tag lp-plan__tag--free">Trial</span>'
          : "";
      const benefits = p.benefits
        .map((b) => {
          const hi = /criador de contas/i.test(b) ? " lp-plan__list-item--hi" : "";
          return `<li class="${hi.trim()}">${b}</li>`;
        })
        .join("");
      const href = isFree
        ? "/register"
        : `/billing/checkout?plan=${encodeURIComponent(p.id)}&cycle=${cycle}`;
      return `
        <article class="lp-plan${pop}" data-plan="${p.id}">
          ${tag}
          <p class="lp-plan__brand">Zayonflow</p>
          <h3>${p.name}</h3>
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

  /* nav mobile */
  const toggle = document.getElementById("lp-nav-toggle");
  const drawer = document.getElementById("lp-drawer");
  if (toggle && drawer) {
    toggle.addEventListener("click", () => {
      const open = drawer.hasAttribute("hidden");
      if (open) drawer.removeAttribute("hidden");
      else drawer.setAttribute("hidden", "");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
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
