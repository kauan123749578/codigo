/* Órbita do dia — SVG no hero do dashboard (BRT). Sem libs novas. */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var CX = 250;
  var CY = 230;
  var R = 165;
  var reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function brtMinutesNow() {
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(new Date());
      var h = 0;
      var m = 0;
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === "hour") h = parseInt(parts[i].value, 10) % 24;
        if (parts[i].type === "minute") m = parseInt(parts[i].value, 10);
      }
      return h * 60 + m;
    } catch (e) {
      var d = new Date();
      return d.getHours() * 60 + d.getMinutes();
    }
  }

  function hhmm(mins) {
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }

  function pt(mins, r) {
    var a = (mins / 1440) * 2 * Math.PI - Math.PI / 2;
    return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
  }

  function el(svg, tag, attrs) {
    var node = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      });
    }
    svg.appendChild(node);
    return node;
  }

  function easeOut(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function countUp(el, to, decimals, animate) {
    if (!el) return;
    var target = Number(to) || 0;
    if (reduced || animate === false) {
      el.textContent =
        decimals > 0 ? target.toFixed(decimals) : String(Math.round(target));
      return;
    }
    var t0 = null;
    var raw = String(el.textContent || "").replace("%", "").replace(",", ".");
    var from = parseFloat(raw);
    if (!isFinite(from)) from = 0;
    function frame(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / 900);
      var v = from + (target - from) * easeOut(p);
      el.textContent =
        decimals > 0 ? v.toFixed(decimals) : String(Math.round(v));
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function readBoot(root) {
    var raw = root.getAttribute("data-orbit") || "{}";
    try {
      return JSON.parse(raw);
    } catch (e) {
      return { contas: 0, taxa: 0, auto: 0, posts: [] };
    }
  }

  function normalizePosts(posts) {
    var out = [];
    if (!Array.isArray(posts)) return out;
    for (var i = 0; i < posts.length; i++) {
      var p = posts[i];
      if (typeof p === "number") {
        out.push({ m: p, status: "done" });
        continue;
      }
      if (!p || typeof p !== "object") continue;
      var m = Number(p.m);
      if (!isFinite(m)) continue;
      out.push({
        m: Math.max(0, Math.min(1439, Math.round(m))),
        status: p.status === "sched" ? "sched" : "done",
      });
    }
    return out;
  }

  function demoState() {
    return {
      contas: 3,
      taxa: 98.4,
      auto: 5,
      posts: [
        { m: 450, status: "done" },
        { m: 540, status: "done" },
        { m: 735, status: "done" },
        { m: 1120, status: "done" },
        { m: 1260, status: "sched" },
      ],
    };
  }

  function buildState(data) {
    var demo =
      window.__ZF_ORBIT_DEMO__ === true ||
      /(?:\?|&)orbit_demo=1(?:&|$)/.test(location.search || "");
    var src = demo ? demoState() : data || {};
    return {
      now: brtMinutesNow(),
      contas: Number(src.contas) || 0,
      taxa: Number(src.taxa) || 0,
      auto: Number(src.auto) || 0,
      posts: normalizePosts(src.posts),
    };
  }

  function renderSvg(svg, state) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    el(svg, "circle", {
      cx: CX,
      cy: CY,
      r: R - 22,
      fill: "none",
      stroke: "rgba(255,255,255,.06)",
    });

    // Anel tracejado girando — presença de movimento no design
    if (!reduced) {
      var spin = el(svg, "g", { class: "zf-orbit-spin" });
      el(spin, "circle", {
        cx: CX,
        cy: CY,
        r: R + 10,
        fill: "none",
        stroke: "rgba(255,255,255,.28)",
        "stroke-width": 1.15,
        "stroke-dasharray": "3 14",
        "stroke-linecap": "round",
      });
      el(spin, "circle", {
        cx: CX,
        cy: CY,
        r: R - 38,
        fill: "none",
        stroke: "rgba(255,255,255,.12)",
        "stroke-width": 0.9,
        "stroke-dasharray": "1 18",
      });
    }

    for (var i = 0; i < 96; i++) {
      var m = i * 15;
      var p = pt(m, R);
      var past = m <= state.now;
      var opacity = past
        ? 0.25 + (0.7 * m) / Math.max(state.now, 1)
        : 0.2;
      el(svg, "circle", {
        cx: p[0],
        cy: p[1],
        r: i % 4 ? 1.5 : 2.6,
        fill: "#fff",
        opacity: opacity.toFixed(3),
      });
    }

    [
      [0, "00"],
      [360, "06"],
      [720, "12"],
      [1080, "18"],
    ].forEach(function (pair) {
      var tp = pt(pair[0], R + 26);
      var t = el(svg, "text", {
        x: tp[0],
        y: tp[1] + 4,
        "text-anchor": "middle",
        fill: "#77777c",
        "font-size": 11,
        "letter-spacing": 1.5,
      });
      t.textContent = pair[1];
    });

    var anchors = [
      [180, 400, 70],
      [540, 410, 368],
      [900, 140, 383],
    ];
    anchors.forEach(function (a) {
      var ap = pt(a[0], R);
      el(svg, "path", {
        d: "M" + ap[0] + " " + ap[1] + "L" + a[1] + " " + a[2],
        stroke: "rgba(255,255,255,.22)",
        "stroke-dasharray": "3 5",
        fill: "none",
      });
      el(svg, "circle", { cx: ap[0], cy: ap[1], r: 3, fill: "#fff" });
    });

    var done = 0;
    var sched = 0;
    state.posts.forEach(function (post) {
      var sp = pt(post.m, R);
      var x = sp[0];
      var y = sp[1];
      var isSched = post.status === "sched" || post.m > state.now;
      var ok = !isSched;
      if (ok) done += 1;
      else sched += 1;
      if (ok) {
        el(svg, "circle", {
          cx: x,
          cy: y,
          r: 15,
          fill: "rgba(255,255,255,.12)",
        });
      }
      el(svg, "path", {
        d:
          "M" +
          x +
          " " +
          (y - 9) +
          "L" +
          (x + 2.2) +
          " " +
          (y - 2.2) +
          "L" +
          (x + 9) +
          " " +
          y +
          "L" +
          (x + 2.2) +
          " " +
          (y + 2.2) +
          "L" +
          x +
          " " +
          (y + 9) +
          "L" +
          (x - 2.2) +
          " " +
          (y + 2.2) +
          "L" +
          (x - 9) +
          " " +
          y +
          "L" +
          (x - 2.2) +
          " " +
          (y - 2.2) +
          "Z",
        fill: ok ? "#fff" : "#0d0d0f",
        stroke: "#fff",
        "stroke-width": 1.2,
      });
    });

    var n = pt(state.now, R);
    if (!reduced) {
      el(svg, "circle", {
        cx: n[0],
        cy: n[1],
        r: 5,
        fill: "#fff",
        class: "zf-orbit-pulse",
      });
    }
    el(svg, "circle", { cx: n[0], cy: n[1], r: 5, fill: "#fff" });
    var labelPt = pt(state.now, R - 30);
    var label = el(svg, "text", {
      x: labelPt[0],
      y: labelPt[1] + 4,
      "text-anchor": "middle",
      fill: "#fff",
      "font-size": 10,
      "font-weight": 600,
      "letter-spacing": 1,
    });
    label.textContent = "AGORA " + hhmm(state.now);

    return { done: done, sched: sched };
  }

  function applyChrome(root, state, tallies, animate) {
    var num = $("#zf-orbit-num", root);
    var sub = $("#zf-orbit-sub", root);
    var v1 = $("#zf-orbit-v1", root);
    var v2 = $("#zf-orbit-v2", root);
    var v3 = $("#zf-orbit-v3", root);
    var bar = $("#zf-orbit-bar", root);
    var svg = $("#zf-orbit-svg", root);
    var doAnim = animate !== false;

    countUp(num, tallies.done, 0, doAnim);
    if (v1) countUp(v1, state.contas, 0, doAnim);
    if (v2) {
      if (reduced || !doAnim) {
        v2.textContent = Number(state.taxa).toFixed(1) + "%";
      } else {
        var t0 = null;
        var fromRaw = parseFloat(String(v2.textContent || "").replace("%", ""));
        var from = isFinite(fromRaw) ? fromRaw : 0;
        function frame(t) {
          if (t0 === null) t0 = t;
          var p = Math.min(1, (t - t0) / 900);
          var v = from + (state.taxa - from) * easeOut(p);
          v2.textContent = v.toFixed(1) + "%";
          if (p < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }
    }
    if (v3) countUp(v3, state.auto, 0, doAnim);
    if (bar) {
      bar.style.width = Math.max(0, Math.min(100, state.taxa)) + "%";
    }
    if (sub) {
      if (state.posts.length === 0) {
        sub.textContent = "Nenhuma publicação ainda hoje";
      } else {
        sub.textContent =
          tallies.done +
          " publicadas · " +
          tallies.sched +
          " agendada" +
          (tallies.sched === 1 ? "" : "s");
      }
    }
    if (svg) {
      var label =
        tallies.done +
        " publicações hoje, " +
        tallies.sched +
        " agendada" +
        (tallies.sched === 1 ? "" : "s") +
        ", " +
        state.contas +
        " contas, taxa " +
        Number(state.taxa).toFixed(1).replace(".", ",") +
        "%";
      svg.setAttribute("aria-label", label);
    }
  }

  function paint(root, data, animate) {
    var svg = $("#zf-orbit-svg", root);
    if (!svg) return;
    var state = buildState(data);
    var tallies = renderSvg(svg, state);
    applyChrome(root, state, tallies, animate);
  }

  function boot() {
    var root = document.getElementById("zf-orbit");
    if (!root) return;
    var data = readBoot(root);
    paint(root, data);

    if (!root.dataset.orbitTimer) {
      root.dataset.orbitTimer = "1";
      window.setInterval(function () {
        // Avança o marcador AGORA; rebusca KPI se possível
        refresh(root);
      }, 60000);
    }
  }

  function refresh(root) {
    var node = root || document.getElementById("zf-orbit");
    if (!node) return;
    fetch("/api/dashboard/kpi", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    })
      .then(function (r) {
        if (!r.ok) throw new Error("kpi");
        return r.json();
      })
      .then(function (j) {
        if (j && j.orbit) {
          node.setAttribute("data-orbit", JSON.stringify(j.orbit));
          paint(node, j.orbit, false);
        } else {
          paint(node, readBoot(node), false);
        }
      })
      .catch(function () {
        paint(node, readBoot(node), false);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  document.addEventListener("ib:page", boot);

  window.ZayonOrbit = { refresh: refresh, boot: boot };
})();
