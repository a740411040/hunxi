"use strict";

(() => {
  class ArchiveStoryPlayer {
    constructor(root, { cue }) {
      this.cue = cue;
      this.active = false;
      this.revision = 0;
      this.frame = 0;
      this.dialog = document.createElement("dialog");
      this.dialog.className = "reel-dialog";
      this.dialog.setAttribute("aria-labelledby", "reel-title");
      this.dialog.innerHTML = `
        <div class="reel-shell">
          <div class="reel-stage" aria-hidden="true"><div class="reel-window"></div></div>
          <header class="reel-head"><div><p class="reel-locator"></p><h2 id="reel-title" tabindex="-1"></h2></div>
            <button class="reel-skip" type="button">跳过演出 <span aria-hidden="true">»</span></button></header>
          <footer class="reel-foot">
            <div class="reel-dialogue" aria-live="polite" aria-atomic="true"><p class="reel-speaker"></p><p class="reel-line"></p></div>
            <div class="reel-nav"><div class="reel-meter" aria-hidden="true"></div>
              <div class="reel-buttons"><button type="button" data-command="previous" aria-label="上一镜" title="上一镜（←）">‹</button>
                <button type="button" data-command="pause" title="暂停或继续（空格）">暂停</button>
                <button type="button" data-command="next" aria-label="下一镜" title="下一镜（→）">›</button>
              </div></div>
          </footer>
        </div>`;
      root.append(this.dialog);
      const get = selector => this.dialog.querySelector(selector);
      this.stage = get(".reel-window");
      this.heading = get("#reel-title");
      this.locator = get(".reel-locator");
      this.speaker = get(".reel-speaker");
      this.line = get(".reel-line");
      this.meter = get(".reel-meter");
      this.pauseButton = get('[data-command="pause"]');
      this.prev = get('[data-command="previous"]');
      this.next = get('[data-command="next"]');
      this.pauseButton.addEventListener("click", () => this.toggle());
      this.prev.addEventListener("click", () => this.seek(this.index - 1));
      this.next.addEventListener("click", () => this.seek(this.index + 1));
      get(".reel-skip").addEventListener("click", () => this.finish());
      this.dialog.addEventListener("cancel", e => { e.preventDefault(); this.finish(); });
      this.dialog.addEventListener("keydown", e => {
        if (!this.active || e.altKey || e.ctrlKey || e.metaKey) return;
        if (!["ArrowLeft", "ArrowRight", "Space"].includes(e.code)) return;
        if (e.code === "Space" && e.target.closest("button") && e.target !== this.pauseButton) return;
        e.preventDefault(); e.stopPropagation();
        if (e.repeat) return;
        if (e.code === "Space") this.toggle();
        else this.seek(this.index + (e.code === "ArrowLeft" ? -1 : 1));
      });
      document.addEventListener("visibilitychange", () => {
        this.lastTime = null;
        if (!document.hidden) this.schedule();
      });
      this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    }
    play(stage, kind, callbacks = {}) {
      const reel = ArchiveStoryReels[stage]?.[kind];
      this.stop();
      if (!reel) return;
      this.callbacks = callbacks;
      this.reel = reel;
      this.chapter = ArchiveChapters[stage];
      this.locator.textContent = kind === "ending" ? "尾声　/　灰烬档案库"
        : this.chapter.chapter + "　/　" + this.chapter.place + (kind === "intro" ? " · 序幕" : " · 余音");
      this.heading.textContent = reel.title;
      this.dialog.style.setProperty("--reel-accent", this.chapter.accent);
      this.meter.replaceChildren(...reel.shots.map(() => {
        const track = document.createElement("i"); track.append(document.createElement("b")); return track;
      }));
      this.cache = new Map();
      this.active = true; this.paused = false;
      this.pauseButton.textContent = "暂停";
      this.dialog.showModal();
      this.heading.focus({ preventScroll: true });
      this.seek(0);
    }
    preload(key) {
      if (!this.cache.has(key)) {
        const promise = new Promise(resolve => {
          const image = new Image();
          image.alt = "";
          image.onload = () => resolve(image);
          image.onerror = () => resolve(null);
          image.src = archiveArt(key);
        });
        this.cache.set(key, promise);
      }
      return this.cache.get(key);
    }
    async artwork(shot) {
      if (shot.cels) {
        const poses = await Promise.all(shot.cels.map(async ([at, key]) => [at, await this.preload(key)]));
        if (poses.every(([, picture]) => picture)) return poses;
      }
      const still = await this.preload(shot.art);
      return [[0, still]];
    }
    async seek(index) {
      if (!this.active || index < 0) return;
      if (index >= this.reel.shots.length) { this.finish(); return; }
      const version = ++this.revision;
      this.index = index;
      this.elapsed = 0; this.lastTime = null; this.ready = false; this.sounded = 0;
      this.prev.disabled = index === 0;
      const nextLabel = index === this.reel.shots.length - 1 ? "结束演出" : "下一镜";
      this.next.setAttribute("aria-label", nextLabel);
      this.next.title = nextLabel + "（→）";
      const shot = this.reel.shots[index];
      const poses = await this.artwork(shot);
      if (version !== this.revision || !this.active) return;
      if (!poses[0][1]) poses[0][1] = await this.preload(this.chapter.id + "-arena");
      if (version !== this.revision || !this.active) return;
      this.speaker.textContent = shot.speaker;
      this.line.textContent = shot.text;
      this.poses = poses; this.cel = -1;
      this.ready = true;
      this.paint(0);
      this.schedule();
      const next = this.reel.shots[index + 1];
      if (next) this.artwork(next);
    }
    paint(progress) {
      let cel = 0;
      while (cel + 1 < this.poses.length && this.poses[cel + 1][0] <= this.elapsed) cel++;
      if (this.cel !== cel) {
        this.cel = cel;
        const picture = this.poses[cel][1];
        this.stage.replaceChildren(...(picture ? [picture] : []));
      }
      const bars = this.meter.children;
      for (let i = 0; i < bars.length; i++) bars[i].firstChild.style.transform =
        "scaleX(" + (i < this.index ? 1 : i === this.index ? progress : 0) + ")";
      // Hold each camera position like a frame photographed on a rostrum camera.
      const step = this.reduced.matches ? 0 : Math.floor(progress * 18) / 18;
      const sign = this.index % 2 === 0 ? 1 : -1;
      this.stage.style.transform = "scale(" + (1.025 + step * .038) + ") translateX(" + sign * (step - .5) * 1.65 + "%)";
    }
    schedule() {
      if (this.frame || !this.active || this.paused || !this.ready || document.hidden) return;
      this.frame = requestAnimationFrame(now => {
        this.frame = 0;
        if (!this.active || this.paused || !this.ready || document.hidden) return;
        this.elapsed += this.lastTime === null ? 0 : Math.min(.2, (now - this.lastTime) / 1000);
        this.lastTime = now;
        const shot = this.reel.shots[this.index];
        const ticks = shot.cue === "knock" ? [0, .44, .92] : [shot.cueAt ?? 0];
        while (this.sounded < ticks.length && this.elapsed >= ticks[this.sounded]) {
          this.cue(shot.cue); this.sounded++;
        }
        if (this.elapsed >= shot.duration) { this.seek(this.index + 1); return; }
        this.paint(this.elapsed / shot.duration);
        this.schedule();
      });
    }
    toggle() {
      this.paused = !this.paused;
      this.lastTime = null;
      this.pauseButton.textContent = this.paused ? "继续" : "暂停";
      this.schedule();
    }
    finish() {
      if (!this.active) return;
      const callbacks = this.callbacks;
      this.stop();
      callbacks?.onEnd?.();
      if (callbacks?.returnFocus?.isConnected) callbacks.returnFocus.focus({ preventScroll: true });
    }
    stop() {
      if (!this.active) return;
      this.active = false; this.ready = false; this.revision++;
      cancelAnimationFrame(this.frame); this.frame = 0;
      this.dialog.close(); this.stage.replaceChildren(); this.cache.clear(); this.poses = null;
      this.line.textContent = ""; this.speaker.textContent = ""; this.callbacks = null;
    }
  }
  globalThis.ArchiveStoryPlayer = ArchiveStoryPlayer;
})();
