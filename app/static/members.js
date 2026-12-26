const SAVE_INTERVAL = 15000;

function durationLabel(value) {
  if (!Number.isFinite(value)) return "";
  const seconds = Math.floor(value);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function mountMembers(root) {
  const video = root.querySelector("video");
  if (!video) return () => {};

  const lessons = JSON.parse(root.querySelector("[data-member-lessons]").textContent);
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const player = root.querySelector("[data-current]");
  const feedback = root.querySelector("[data-feedback]");
  const completionForm = root.querySelector("[data-completion-form]");
  const completeButton = root.querySelector("[data-complete]");
  const links = root.querySelectorAll(".mh-lesson-link");
  const previous = root.querySelector("[data-previous]");
  const following = root.querySelector("[data-next]");
  const readOnly = player.dataset.readOnly === "true";
  const lifecycle = new AbortController();
  const pending = new Map();
  const submittedPositions = new Map(lessons.map(({ id, position }) => [id, position]));
  let current = byId.get(player.dataset.current);
  let positionReady = false;
  let played = false;
  let saveTimer;
  let completingId = null;

  function listen(element, event, handler) {
    element.addEventListener(event, handler, { signal: lifecycle.signal });
  }

  function notify(message) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }

  function persist(lesson, payload) {
    const send = async () => {
      const response = await fetch(`/membros/progresso/${encodeURIComponent(lesson.id)}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": completionForm.elements.csrf_token.value,
        },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      if (!response.ok || !(await response.json()).ok) throw new Error("Falha ao salvar progresso");
    };
    if (payload.complete) return send();
    const previousSave = pending.get(lesson.id);
    const request = previousSave ? previousSave.catch(() => {}).then(send) : send();
    pending.set(lesson.id, request);
    const clear = () => {
      if (pending.get(lesson.id) === request) pending.delete(lesson.id);
    };
    request.then(clear, clear);
    return request;
  }

  function savePosition() {
    if (readOnly || !positionReady || !played || !Number.isFinite(video.currentTime)) return;
    const lesson = current;
    const position = Math.floor(video.currentTime * 10) / 10;
    if (position === submittedPositions.get(lesson.id)) return;
    lesson.position = position;
    submittedPositions.set(lesson.id, position);
    persist(lesson, { position }).catch(() => {
      if (submittedPositions.get(lesson.id) === position) submittedPositions.delete(lesson.id);
      if (current === lesson && !lifecycle.signal.aborted) {
        notify("Não foi possível salvar a posição. A página tentará novamente durante a reprodução.");
      }
    });
  }

  function renderProgress() {
    if (readOnly) return;
    const done = lessons.filter((lesson) => lesson.completed).length;
    root.querySelector("progress").value = done;
    root.querySelector("[data-percent]").textContent = `${Math.round(done / lessons.length * 100)}%`;
    root.querySelector("[data-progress-count]").textContent =
      `${done} de ${lessons.length} ${lessons.length === 1 ? "aula concluída" : "aulas concluídas"}`;
    if (completeButton) {
      completeButton.disabled = current.completed || Boolean(completingId);
      completeButton.textContent = current.completed ? "Aula concluída" : "Marcar como concluída";
    }
  }

  function renderLinks() {
    for (const link of links) {
      const lesson = byId.get(link.dataset.lesson);
      if (lesson === current) {
        link.setAttribute("aria-current", "true");
        link.closest("details").open = true;
      } else {
        link.removeAttribute("aria-current");
      }
      link.querySelector("[data-play-icon]").hidden = lesson.completed;
      link.querySelector("[data-check-icon]").hidden = !lesson.completed;
      link.querySelector("[data-lesson-meta]").textContent = [
        durationLabel(lesson.duration),
        lesson === current ? "Aula atual" : lesson.completed ? "Concluída" : lesson.position ? "Em andamento" : "Não assistida",
      ].filter(Boolean).join(" · ");
    }
  }

  function updateNav(link, lesson) {
    link.hidden = !lesson;
    link.dataset.lesson = lesson?.id || "";
    if (lesson) link.href = `/membros?aula=${encodeURIComponent(lesson.id)}`;
    else link.removeAttribute("href");
  }

  function renderLesson() {
    const number = (value) => String(value).padStart(2, "0");
    root.querySelector("[data-module]").textContent = `Módulo ${number(current.module_number)} · ${current.module_title}`;
    root.querySelector("[data-title]").textContent = current.title;
    root.querySelector("[data-duration]").textContent =
      [`Aula ${number(current.number)}`, durationLabel(current.duration)].filter(Boolean).join(" · ");
    video.setAttribute("aria-label", current.title);
    if (completionForm) completionForm.action = `/membros/concluir/${encodeURIComponent(current.id)}`;
    updateNav(previous, lessons[current.number - 2]);
    updateNav(following, lessons[current.number]);
    previous.parentElement.hidden = previous.hidden && following.hidden;
    const description = root.querySelector("[data-description]");
    const materials = root.querySelector("[data-materials]");
    description.textContent = current.description;
    description.hidden = !current.description;
    materials.querySelector("ul").replaceChildren(...current.materials.map((material) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = material.url;
      link.textContent = material.label;
      item.append(link);
      return item;
    }));
    materials.hidden = !current.materials.length;
    root.querySelector("[data-resources]").hidden = description.hidden && materials.hidden;
    renderLinks();
    renderProgress();
  }

  function restorePosition() {
    if (Number.isFinite(video.duration)) {
      if (current.duration === null) {
        current.duration = video.duration;
        renderLesson();
      }
      if (current.position > 0) video.currentTime = Math.min(current.position, Math.max(0, video.duration - 0.25));
    }
    positionReady = true;
  }

  listen(video, "loadedmetadata", restorePosition);
  listen(video, "play", () => {
    played = true;
    if (!readOnly && !saveTimer) saveTimer = setInterval(savePosition, SAVE_INTERVAL);
  });
  function stopSaving() {
    clearInterval(saveTimer);
    saveTimer = undefined;
    savePosition();
  }
  listen(video, "pause", stopSaving);
  listen(video, "ended", stopSaving);
  listen(video, "contextmenu", (event) => event.preventDefault());
  listen(document, "visibilitychange", () => {
    if (document.hidden) savePosition();
  });
  listen(window, "pagehide", savePosition);

  listen(root, "click", (event) => {
    const link = event.target.closest("a[data-lesson]");
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const lesson = byId.get(link.dataset.lesson);
    if (!lesson) return;
    event.preventDefault();
    if (lesson === current) return;

    stopSaving();
    video.pause();
    current = lesson;
    positionReady = false;
    played = false;
    player.dataset.current = current.id;
    video.preload = current.position ? "metadata" : "none";
    video.src = current.src;
    const url = `/membros?aula=${encodeURIComponent(current.id)}`;
    history.replaceState({ ...history.state, url }, "", url);
    notify("");
    renderLesson();
  });

  if (completionForm) listen(completionForm, "submit", async (event) => {
    event.preventDefault();
    if (current.completed || completingId) return;
    const lesson = current;
    completingId = lesson.id;
    renderProgress();
    notify("Salvando conclusão…");
    stopSaving();
    try {
      await persist(lesson, { complete: true });
      lesson.completed = true;
      if (current === lesson) notify("Aula marcada como concluída.");
    } catch (_) {
      if (current === lesson) notify("Não foi possível concluir a aula. Tente novamente.");
    } finally {
      completingId = null;
      if (!lifecycle.signal.aborted) {
        renderLinks();
        renderProgress();
      }
    }
  });

  if (video.readyState >= 1) restorePosition();
  return () => {
    savePosition();
    lifecycle.abort();
    video.pause();
  };
}
