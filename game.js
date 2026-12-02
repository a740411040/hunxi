"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const chapters = globalThis.ArchiveChapters;
  const scene = new ArchiveScene($("arena"));
  const saveKey = "severed-protocol.progress.v1";
  const soundKey = "severed-protocol.sound.v1";
  const step = 1 / 60;
  let storageFailed = false;

  function readProgress() {
    try {
      const s = JSON.parse(localStorage.getItem(saveKey) || "null");
      return s?.version === 1 && Number.isInteger(s.cleared) && s.cleared >= 0 && s.cleared <= chapters.length ? s.cleared : 0;
    } catch { return 0; }
  }
  let progress = readProgress();
  let muted = false;
  try { muted = localStorage.getItem(soundKey) === "off"; } catch { /* Session sound controls still work. */ }
  let audio;
  function armAudio() {
    if (muted) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!audio && Audio) audio = new Audio();
      if (audio?.state === "suspended") audio.resume().catch(() => {});
    } catch { /* Gameplay does not depend on an audio device. */ }
  }
  function tone(freq, duration, options = {}) {
    if (muted || !audio || audio.state !== "running") return;
    const { end = freq, type = "sine", gain = .05, delay = 0 } = options;
    const osc = audio.createOscillator(), vol = audio.createGain();
    const time = audio.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, end), time + duration);
    vol.gain.setValueAtTime(.0001, time);
    vol.gain.exponentialRampToValueAtTime(gain, time + .013);
    vol.gain.exponentialRampToValueAtTime(.0001, time + duration);
    osc.connect(vol).connect(audio.destination);
    osc.start(time); osc.stop(time + duration + .02);
    osc.onended = () => { osc.disconnect(); vol.disconnect(); };
  }
  function soundEffect(kind, event) {
    if (muted || audio?.state !== "running") return;
    if (event && ArchiveCombatSound.play(audio, event, currentStage)) return;
    switch (kind) {
      case "bell": tone(392, .45); tone(784, .48, { gain: .018, delay: .045 }); break;
      case "windup": tone(198, .23, { end: 238, gain: .024 }); break;
      case "release": tone(149, .23, { end: 53, type: "triangle", gain: .043 }); break;
      case "restored": tone(440, .36); tone(660, .45, { delay: .12 }); break;
      case "phase": tone(112, .75, { end: 42, gain: .09 }); tone(294, .83, { end: 213, gain: .035 }); break;
      case "death": tone(174, .7, { end: 57 }); break;
      case "clear": [293.66, 369.99, 440].forEach((f, i) => tone(f, .65, { delay: i * .13 })); break;
    }
  }

  function storyCue(kind) {
    switch (kind) {
      case "bell": soundEffect("bell"); break;
      case "knock":
        tone(173, .11, { end: 60, type: "triangle", gain: .11 });
        tone(83, .19, { end: 55, gain: .045 });
        break;
      case "paper": tone(620, .22, { end: 219, type: "triangle", gain: .027 }); break;
      case "star":
        tone(610, .38, { gain: .035 });
        tone(916, .42, { gain: .016, delay: .065 });
        break;
      case "turn": tone(132, .49, { end: 277, type: "triangle", gain: .042 }); break;
      case "hush": tone(211, .29, { end: 82, gain: .027 }); break;
      case "tide": tone(116, .63, { end: 58, gain: .054 }); break;
      case "voice": tone(247, .42, { end: 293, gain: .035 }); break;
    }
  }

  const keys = { KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
    KeyJ: "light", KeyK: "heavy", Space: "roll", KeyR: "heal" };
  const heldKeys = new Set(), pointers = new Map();
  const touchButtons = [...document.querySelectorAll("[data-input]")];
  let currentView = "title", storyKind = "intro", currentStage = 0;
  let simulation = null, paused = false, stateKind = "", requestId = 0;
  let journalIndex = 0, journalForm = 0, accumulator = 0, lastClock = 0, finishDelay = 0;
  let toastTimer;

  function toast(message) {
    $("toast").textContent = message; $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3500);
  }
  function recordClear(index) {
    progress = Math.max(progress, readProgress(), index + 1);
    try { localStorage.setItem(saveKey, JSON.stringify({ version: 1, cleared: progress })); }
    catch { storageFailed = true; toast("浏览器未开放存档空间，本次打开期间仍可继续通关。"); }
  }
  function clearInput() {
    heldKeys.clear(); pointers.clear();
    for (const b of touchButtons) b.classList.remove("pressed");
    if (simulation) simulation.buffer = null;
    accumulator = 0; lastClock = 0;
  }
  function held(name) {
    for (const code of heldKeys) if (keys[code] === name) return true;
    for (const value of pointers.values()) if (value === name) return true;
    return false;
  }
  function activeInput() { return currentView === "battle" && !paused && simulation?.status === "active"; }
  function icon(id, glyph, label) {
    const b = $(id); b.querySelector("use").setAttribute("href", "#i-" + glyph);
    b.setAttribute("aria-label", label); b.title = label;
  }
  function refreshSound() {
    icon("sound", muted ? "muted" : "sound", muted ? "开启声音" : "静音");
    $("sound").setAttribute("aria-pressed", String(!muted));
  }
  $("sound").addEventListener("click", () => {
    muted = !muted;
    try { localStorage.setItem(soundKey, muted ? "off" : "on"); } catch { /* In-memory preference. */ }
    if (muted && audio) audio.suspend().catch(() => {});
    else {
      armAudio();
      if (audio) audio.resume().then(() => soundEffect("bell")).catch(() => {});
    }
    refreshSound();
  });
  refreshSound();
  const root = $("game");
  const storyPlayer = new ArchiveStoryPlayer(root, { cue: storyCue });
  if (!root.requestFullscreen || !document.fullscreenEnabled) $("fullscreen").hidden = true;
  $("fullscreen").addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch { toast("当前窗口无法进入全屏。"); }
  });
  document.addEventListener("fullscreenchange", () => {
    icon("fullscreen", document.fullscreenElement ? "small" : "full", document.fullscreenElement ? "退出全屏" : "进入全屏");
    if (currentView === "battle") scene.resize();
  });

  function view(name) {
    storyPlayer.stop();
    clearInput(); requestId++; finishDelay = 0; paused = false;
    for (const d of [$("state-dialog"), $("info-dialog")]) if (d.open) d.close();
    currentView = name; root.dataset.view = name;
    for (const key of ["title", "story", "battle"]) $(key + "-view").hidden = key !== name;
    $("pause").hidden = name !== "battle"; $("phase-reveal").hidden = true; $("move-callout").hidden = true;
  }
  function title(focus = false) {
    view("title"); simulation = null;
    progress = Math.max(progress, readProgress());
    const completed = progress === chapters.length;
    $("enter").querySelector("span").textContent = completed ? "重访档案库" : progress ? "继续旅程" : "进入档案库";
    $("node-label").textContent = completed ? "原声已归档" : progress ? "已抵达节点" : "初始节点";
    $("node-place").textContent = progress && !completed ? chapters[progress].place : "灰烬档案库";
    if (focus) $("enter").focus({ preventScroll: true });
  }
  function displayStory(kind, index) {
    view("story"); simulation = null; currentStage = index; storyKind = kind;
    const ch = chapters[index], intro = kind === "intro", ending = kind === "ending";
    $("story-view").scrollTop = 0;
    document.querySelector(".story-copy").scrollTop = 0;
    $("story-environment").style.backgroundImage = 'url("' + archiveArt(ending ? "cover" : ch.id + "-arena") + '")';
    $("story-figure").src = archiveArt(ending ? "deepseek-idle" : ch.id + "-1");
    $("story-figure").alt = ending ? "鲸娘剑士 DeepSeek" : ch.name + "的原相";
    $("story-node").textContent = ending ? "尾声 · 灰烬档案库" : ch.chapter + (intro ? " · 节点 " + ch.numeral : " · 声纹已归档");
    $("story-title").textContent = ending ? "她们的原声" : intro ? ch.place : ch.relic;
    $("story-who").textContent = ending ? "DeepSeek · 档案修复者" : (intro ? "" : "已净化 · ") + ch.name + " · " + ch.titles[0];
    $("story-body").textContent = ending
      ? "DeepSeek 把四段声纹错开半拍，重新播放那封求救信。豆包先吸了一口气，Claude 念错了一个字，Gemini 停了一下，白龙才跟上来。原来开头的「我」，她们每个人都说过。"
      : intro ? ch.intro : ch.outro;
    $("story-quote").textContent = "「" + (ending ? "请勿删除我。也请留着我说错的那一句。" : intro ? ch.greeting : ch.farewell) + "」";
    $("story-lead").hidden = intro;
    $("story-lead").textContent = ending ? (storageFailed ? "四道声纹已在本次旅程中恢复。" : "四道声纹已保存至残响档案。") : ch.lead;
    $("first-keys").hidden = !(intro && index === 0);
    $("story-go").disabled = false;
    $("story-go").querySelector("span").textContent = ending ? "打开残响档案" : intro ? "拔刀迎战" : index === 3 ? "播放原声" : "前往" + chapters[index + 1].place;
    if (intro) scene.preload(ch).catch(() => {});
    $("story-title").focus({ preventScroll: true });
    storyPlayer.play(index, kind, { returnFocus: $("story-title") });
  }
  $("enter").addEventListener("click", () => { armAudio(); displayStory("intro", progress === chapters.length ? 0 : progress); });
  $("story-home").addEventListener("click", () => title(true));
  $("story-replay").addEventListener("click", () => {
    if (storyPlayer.active || $("story-go").disabled) return;
    armAudio();
    storyPlayer.play(currentStage, storyKind, { returnFocus: $("story-replay") });
  });
  $("story-go").addEventListener("click", () => {
    if (storyPlayer.active) return;
    armAudio();
    if (storyKind === "intro") startFight(currentStage);
    else if (storyKind === "ending") { title(); openInfo("journal"); }
    else if (currentStage === 3) displayStory("ending", 3);
    else displayStory("intro", currentStage + 1);
  });

  async function startFight(index) {
    const ticket = ++requestId;
    $("story-go").disabled = true;
    try { await scene.preload(chapters[index]); }
    catch (err) {
      if (ticket === requestId) { $("story-go").disabled = false; toast(err.message + "，请检查游戏的 assets 文件夹后重试。"); }
      return;
    }
    if (ticket !== requestId) return;
    currentStage = index; view("battle");
    simulation = new ArchiveCombat(index); scene.reset(); scene.resize();
    $("battle-view").style.setProperty("--accent", chapters[index].accent);
    $("battle-view").style.setProperty("--battle-plate", 'url("' + archiveArt(chapters[index].id + "-arena") + '")');
    $("battle-place").textContent = chapters[index].place;
    $("announce").textContent = chapters[index].place + "，挑战" + chapters[index].name;
    syncHud(true); scene.paint(simulation); soundEffect("bell");
    if (document.hidden) pauseFight();
  }
  function syncHud(reset = false) {
    const sim = simulation, p = sim.player, b = sim.boss, ch = sim.chapter;
    const hp = Math.ceil(p.hp), stamina = Math.floor(p.stamina), bhp = Math.ceil(b.hp);
    const update = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
    update("player-hp", hp + " / 100"); update("flasks", "修复瓶 × " + p.flasks);
    update("boss-name", ch.name + " · " + ch.titles[b.phase - 1]); update("boss-hp", bhp + " / " + b.max);
    update("boss-phase", b.phase === 1 ? "原相" : "异相");
    for (const [id, value, max] of [["health-fill", hp, 100], ["stamina-fill", stamina, 100], ["boss-fill", bhp, b.max]]) {
      const fill = $(id), meter = fill.parentElement;
      if (reset || meter.getAttribute("aria-valuenow") !== String(value) || meter.getAttribute("aria-valuemax") !== String(max)) {
        meter.setAttribute("aria-valuenow", value); meter.setAttribute("aria-valuemax", max);
        fill.style.transform = "scaleX(" + value / max + ")";
        const chip = meter.querySelector(".chip");
        if (chip) {
          if (reset) chip.style.transition = "none";
          chip.style.transform = fill.style.transform;
          if (reset) { chip.getBoundingClientRect(); chip.style.removeProperty("transition"); }
        }
      }
    }
    const cast = b.cast;
    $("move-callout").hidden = !cast || sim.status !== "active";
    if (cast) { update("move-name", cast.move.name); update("move-hint", cast.move.hint); }
    $("phase-reveal").hidden = sim.status !== "shifting" || sim.hitstop > 0;
    if (sim.status === "shifting") { update("phase-title", ch.titles[1]); update("phase-line", ch.turning); }
  }
  function openState(kind) {
    clearInput(); paused = true; stateKind = kind;
    const death = kind === "death";
    $("state-title").textContent = death ? "信号消散" : "战斗暂停";
    $("state-copy").textContent = death ? "声纹还留在这个节点。再听一次前摇，等她收招再出剑。" : "战场与精力恢复已暂停。";
    $("state-go").querySelector("span").textContent = death ? "重试本关" : "继续战斗";
    if (!$("state-dialog").open) $("state-dialog").showModal();
    $("state-go").focus();
  }
  function pauseFight() {
    if (currentView === "battle" && !paused && ["active", "shifting"].includes(simulation?.status)) openState("pause");
  }
  function resumeFight() {
    if (stateKind !== "pause") return;
    $("state-dialog").close(); clearInput(); paused = false; stateKind = "";
  }
  $("pause").addEventListener("click", pauseFight);
  $("state-go").addEventListener("click", () => {
    armAudio();
    if (stateKind === "death") startFight(currentStage);
    else resumeFight();
  });
  $("state-home").addEventListener("click", () => title(true));
  $("state-dialog").addEventListener("cancel", e => { e.preventDefault(); if (stateKind === "pause") resumeFight(); });

  function frame(now) {
    const dt = lastClock ? Math.min(.10, Math.max(0, (now - lastClock) / 1000)) : 0;
    lastClock = now;
    if (currentView === "battle" && simulation && !paused) {
      const sim = simulation;
      if (finishDelay > 0) {
        accumulator += dt;
        while (accumulator >= step && finishDelay > 0) {
          if (sim.hitstop === 0) finishDelay -= step;
          sim.step(step); accumulator -= step;
        }
        scene.paint(sim, dt);
        if (finishDelay <= 0) {
          if (sim.status === "cleared") displayStory("clear", currentStage);
          else openState("death");
        }
      } else {
        accumulator += dt;
        while (accumulator >= step) {
          if (sim.status === "active" && !sim.buffer && !sim.player.action) {
            if (held("heavy")) sim.press("heavy"); else if (held("light")) sim.press("light");
          }
          sim.step(step, Number(held("right")) - Number(held("left")));
          accumulator -= step;
          let landed = false;
          for (const e of sim.takeEvents()) {
            scene.event(e, sim); soundEffect(e.type, e);
            if (e.type === "bossHit" || e.type === "playerHit") landed = true;
            if (e.type === "phase") $("announce").textContent = sim.chapter.name + "进入异相，" + sim.chapter.titles[1];
            if (e.type === "clear" || e.type === "death") {
              if (e.type === "clear") recordClear(currentStage);
              finishDelay = e.type === "clear" ? .55 : .42;
              accumulator = 0;
              $("pause").hidden = true;
            }
          }
          // Always present the contact pose, even if a slow display has queued several ticks.
          if (landed) { accumulator = Math.min(accumulator, step); break; }
        }
        syncHud(); scene.paint(sim, dt);
      }
    }
    requestAnimationFrame(frame);
  }

  function renderJournal() {
    const ch = chapters[journalIndex];
    for (const [i, b] of [...$("journal-tabs").children].entries()) b.setAttribute("aria-pressed", String(i === journalIndex));
    for (const b of document.querySelectorAll("[data-form]")) b.setAttribute("aria-pressed", String(Number(b.dataset.form) === journalForm));
    $("journal-image").src = archiveArt(ch.id + "-" + (journalForm + 1));
    $("journal-image").alt = ch.name + " · " + ch.titles[journalForm];
    $("journal-place").textContent = ch.chapter + " · " + ch.place + (journalIndex < progress ? " · 已净化" : "");
    $("journal-name").textContent = ch.titles[journalForm];
    $("journal-lore").textContent = ch.lore[journalForm];
    $("journal-moves").textContent = "招式　" + globalThis.ArchiveMoves[journalIndex][journalForm].map(m => m.name).join(" / ");
    $("journal-play").disabled = journalIndex > progress;
    $("journal-play").textContent = journalIndex > progress ? "净化" + chapters[journalIndex - 1].name + "后可挑战" : journalIndex < progress ? "重访此章 →" : "进入此章 →";
    $("journal-intro").hidden = journalIndex > progress;
    $("journal-clear").hidden = journalIndex >= progress;
    $("journal-ending").hidden = progress < chapters.length;
  }
  chapters.forEach((ch, i) => {
    const b = document.createElement("button"); b.textContent = ch.name;
    b.addEventListener("click", () => { journalIndex = i; journalForm = 0; renderJournal(); });
    $("journal-tabs").append(b);
  });
  for (const b of document.querySelectorAll("[data-form]")) b.addEventListener("click", () => { journalForm = Number(b.dataset.form); renderJournal(); });
  $("journal-play").addEventListener("click", () => { if (journalIndex <= progress) { armAudio(); displayStory("intro", journalIndex); } });
  function replayJournal(kind, button) {
    if (storyPlayer.active || button.hidden) return;
    const index = kind === "ending" ? chapters.length - 1 : journalIndex;
    armAudio();
    storyPlayer.play(index, kind, { onEnd: renderJournal, returnFocus: button });
  }
  for (const kind of ["intro", "clear", "ending"]) {
    const button = $("journal-" + kind);
    button.addEventListener("click", () => replayJournal(kind, button));
  }
  function openInfo(which) {
    const journal = which === "journal";
    $("info-title").textContent = journal ? "残响档案" : "操作指南";
    $("journal-content").hidden = !journal; $("guide-content").hidden = journal;
    if (journal) { journalIndex = Math.min(progress, 3); journalForm = 0; renderJournal(); }
    $("info-dialog").showModal(); $("info-close").focus();
  }
  $("open-journal").addEventListener("click", () => openInfo("journal"));
  $("open-guide").addEventListener("click", () => openInfo("guide"));
  $("info-close").addEventListener("click", () => $("info-dialog").close());

  window.addEventListener("keydown", e => {
    if (storyPlayer.active || e.altKey || e.ctrlKey || e.metaKey || currentView !== "battle") return;
    if (e.code === "Escape" || e.code === "KeyP") {
      if (e.repeat) { e.preventDefault(); return; }
      if (paused && stateKind === "pause") { e.preventDefault(); resumeFight(); }
      else if (!paused) { e.preventDefault(); pauseFight(); }
      return;
    }
    const name = keys[e.code]; if (!name || paused) return;
    e.preventDefault();
    if (e.repeat) return;
    heldKeys.add(e.code);
    if (activeInput() && name !== "left" && name !== "right") simulation.press(name);
  });
  window.addEventListener("keyup", e => { heldKeys.delete(e.code); });
  for (const button of touchButtons) {
    const name = button.dataset.input;
    button.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (!activeInput()) return;
      button.setPointerCapture(e.pointerId); pointers.set(e.pointerId, name); button.classList.add("pressed"); armAudio();
      if (name !== "left" && name !== "right") simulation.press(name);
    });
    const release = e => { pointers.delete(e.pointerId); if (![...pointers.values()].includes(name)) button.classList.remove("pressed"); };
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(event, release);
    button.addEventListener("click", e => {
      if (e.detail === 0 && activeInput() && name !== "left" && name !== "right") simulation.press(name);
    });
  }
  window.addEventListener("blur", () => { clearInput(); pauseFight(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { clearInput(); pauseFight(); } });
  window.addEventListener("storage", e => {
    if (e.key !== saveKey) return;
    progress = Math.max(progress, readProgress());
    if (currentView !== "title" || storyPlayer.active) return;
    if (!$("info-dialog").open) title();
    else if (!$("journal-content").hidden) renderJournal();
  });
  new ResizeObserver(() => { if (currentView === "battle" && simulation) { scene.resize(); scene.paint(simulation); } }).observe($("arena"));
  title();
  requestAnimationFrame(frame);
})();
