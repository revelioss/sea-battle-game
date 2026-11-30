/* Game UI, story, placement, battle loop, canvas rendering */
(function () {
  "use strict";

  const D = window.GAME_DATA;
  const B = window.Battle;
  const SFX = window.SFX;

  const $ = function (id) { return document.getElementById(id); };

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function speakerName(who) {
    if (who === "kraken") return "Капитан Кракен";
    const c = D.CAPTAINS[who];
    return c ? c.fullName : who;
  }

  function speakerPortrait(who) {
    return D.PORTRAITS[who] || D.PORTRAITS.elya;
  }

  /* ---------- save ---------- */
  function defaultSave() {
    return { unlocked: 1, captain: null, muted: false, introSeen: false, completed: [] };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(D.SAVE_KEY);
      if (!raw) return defaultSave();
      const s = JSON.parse(raw);
      return Object.assign(defaultSave(), s);
    } catch (e) {
      return defaultSave();
    }
  }

  function writeSave() {
    try { localStorage.setItem(D.SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  let save = loadSave();

  /* ---------- app state ---------- */
  const app = {
    screen: "title",
    story: null,
    level: null,
    captain: save.captain ? D.CAPTAINS[save.captain] : null,
    player: null,
    enemy: null,
    ai: null,
    placing: null,
    battle: null,
    busy: false
  };

  /* ---------- screens ---------- */
  const SCREENS = ["title", "captain", "story", "levels", "help", "place", "battle", "result"];

  function showScreen(name, bg) {
    app.screen = name;
    SCREENS.forEach(function (s) {
      const el = $("screen-" + s);
      if (el) el.classList.toggle("hidden", s !== name);
    });
    const back = $("btn-back");
    const showBack = name === "captain" || name === "levels" || name === "help" || name === "place";
    back.classList.toggle("hidden", !showBack);
    const screen = $("screen-" + name);
    const image = bg || (name === "title" ? "assets/title_screen.jpg" : null);
    if (screen && image) screen.style.backgroundImage = "url('" + image + "')";
    else if (screen && !image && name !== "story") {
      if (app.level) screen.style.backgroundImage = "url('" + app.level.bg + "')";
    }
  }

  let toastTimer = 0;
  function toast(msg, ms) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, ms || 1800);
  }

  /* ---------- Board view ---------- */
  function BoardView(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.side = null;
    this.hideShips = true;
    this.hover = null;
    this.preview = null;
    this.particles = [];
    this.flashes = [];
    this.inkTurns = 0;
    this.css = 400;
    this.dpr = 1;
    this.pad = 22;
    this.cell = 20;
    this.time = 0;
  }

  BoardView.prototype.setSide = function (side) {
    this.side = side;
    this.resize();
  };

  BoardView.prototype.resize = function (maxH) {
    if (!this.side) return;
    const size = this.side.size;
    const wrap = this.canvas.parentElement;
    const availW = Math.max(180, wrap.clientWidth || 320);
    let availH = maxH != null ? maxH : (wrap.clientHeight || availW);
    if (availH < 120 && maxH == null) availH = availW;
    const css = Math.floor(Math.max(160, Math.min(availW, availH, 520)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.css = css;
    this.dpr = dpr;
    this.canvas.style.width = css + "px";
    this.canvas.style.height = css + "px";
    this.canvas.width = Math.floor(css * dpr);
    this.canvas.height = Math.floor(css * dpr);
    this.pad = Math.max(18, Math.floor(css * 0.08));
    this.cell = (css - this.pad * 1.15) / size;
  };

  BoardView.prototype.cellAtEvent = function (ev) {
    const r = this.canvas.getBoundingClientRect();
    const pt = ev.touches && ev.touches[0] ? ev.touches[0] : (ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev);
    const x = pt.clientX - r.left;
    const y = pt.clientY - r.top;
    const gx = Math.floor((x - this.pad) / this.cell);
    const gy = Math.floor((y - this.pad) / this.cell);
    if (!this.side || !B.inBounds(this.side.size, gx, gy)) return null;
    return { x: gx, y: gy };
  };

  BoardView.prototype.cellCenter = function (x, y) {
    return {
      x: this.pad + (x + 0.5) * this.cell,
      y: this.pad + (y + 0.5) * this.cell
    };
  };

  BoardView.prototype.burst = function (x, y, typ) {
    const c = this.cellCenter(x, y);
    const n = typ === "sink" || typ === "boom" ? 22 : typ === "radar" ? 10 : 14;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.4 + Math.random() * 2.2;
      let color = "#fff";
      if (typ === "hit" || typ === "sink") color = ["#ffd37a", "#ff6b3d", "#ff2d2d", "#fff3c4"][i % 4];
      else if (typ === "miss") color = ["#d8f4ff", "#8ad7ff", "#ffffff", "#4fa8d8"][i % 4];
      else if (typ === "boom") color = ["#ffee88", "#ff9933", "#555", "#ffdd55"][i % 4];
      else if (typ === "radar") color = ["#8ef7ff", "#fff", "#3cf"][i % 3];
      else if (typ === "scout") color = ["#ffb347", "#fff3c4", "#ff7"][i % 3];
      else if (typ === "tentacle") color = ["#c37bff", "#6b1e8c", "#f0c"][i % 3];
      else if (typ === "ink") color = ["#2a1240", "#5b2a8a", "#111"][i % 3];
      else if (typ === "repair") color = ["#8ff0a0", "#fff", "#3c9"][i % 3];
      this.particles.push({
        x: c.x, y: c.y,
        vx: Math.cos(ang) * sp * this.cell * 0.12,
        vy: Math.sin(ang) * sp * this.cell * 0.12,
        life: 1,
        typ: typ,
        r: this.cell * (0.08 + Math.random() * 0.14),
        color: color
      });
    }
    this.flashes.push({ x: x, y: y, typ: typ, life: 1 });
    if (typ === "radar") {
      this.particles.push({
        x: c.x, y: c.y, vx: 0, vy: 0, life: 1, typ: "ring", r: this.cell * 0.2,
        color: "rgba(80,230,255,0.8)", grow: this.cell * 2.2
      });
    }
  };

  BoardView.prototype.draw = function (t) {
    this.time = t;
    if (!this.side) return;
    const ctx = this.ctx;
    const dpr = this.dpr;
    const css = this.css;
    const pad = this.pad;
    const cell = this.cell;
    const size = this.side.size;
    const board = this.side.board;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, css, css);

    const g = ctx.createLinearGradient(0, 0, 0, css);
    g.addColorStop(0, "#0c4c66");
    g.addColorStop(1, "#08344a");
    ctx.fillStyle = g;
    roundRect(ctx, 0, 0, css, css, 10);
    ctx.fill();

    ctx.font = "bold " + Math.max(9, Math.floor(cell * 0.32)) + "px Trebuchet MS,sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f3de9b";
    for (let i = 0; i < size; i++) {
      ctx.fillText(D.LETTERS[i] || String(i + 1), pad + (i + 0.5) * cell, pad * 0.48);
      ctx.fillText(String(i + 1), pad * 0.45, pad + (i + 0.5) * cell);
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        this.drawCell(ctx, x, y, board[y][x], pad + x * cell, pad + y * cell, cell);
      }
    }

    this.drawHulls(ctx, pad, cell);
    // hit marks above hulls
    if (!this.hideShips) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const cl = board[y][x];
          if (cl.shot && cl.shipId != null) {
            const ship = findShipByCell(this.side, x, y);
            const px = pad + x * cell, py = pad + y * cell;
            if (ship && ship.sunk) drawSunkMark(ctx, px, py, cell);
            drawHit(ctx, px, py, cell);
          }
        }
      }
    }

    if (this.preview && this.preview.cells) {
      ctx.save();
      this.preview.cells.forEach(function (c) {
        if (!B.inBounds(size, c.x, c.y)) return;
        ctx.fillStyle = this.preview.ok ? "rgba(80,220,120,0.45)" : "rgba(220,60,50,0.4)";
        ctx.strokeStyle = this.preview.ok ? "#7dff9a" : "#ff8a7a";
        ctx.lineWidth = 2;
        const px = pad + c.x * cell;
        const py = pad + c.y * cell;
        roundRect(ctx, px + 2, py + 2, cell - 4, cell - 4, 4);
        ctx.fill();
        ctx.stroke();
      }.bind(this));
      ctx.restore();
    }

    if (this.hover && B.inBounds(size, this.hover.x, this.hover.y)) {
      ctx.strokeStyle = "rgba(255,230,120,0.95)";
      ctx.lineWidth = 2.5;
      roundRect(ctx, pad + this.hover.x * cell + 1, pad + this.hover.y * cell + 1, cell - 2, cell - 2, 4);
      ctx.stroke();
    }

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= 0.025;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      if (p.typ === "ring") {
        ctx.beginPath();
        ctx.arc(p.x, p.y, (p.grow || cell) * (1 - p.life) + p.r, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(80,230,255," + (p.life * 0.8) + ")";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * Math.max(0.2, p.life), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= 0.06;
      if (f.life <= 0) { this.flashes.splice(i, 1); continue; }
      const px = pad + f.x * cell;
      const py = pad + f.y * cell;
      ctx.globalAlpha = f.life * 0.55;
      ctx.fillStyle = f.typ === "miss" ? "#fff" : (f.typ === "radar" ? "#8ef7ff" : "#ffe27a");
      ctx.fillRect(px, py, cell, cell);
      ctx.globalAlpha = 1;
    }
  };

  BoardView.prototype.drawHulls = function (ctx, pad, cell) {
    if (!this.side || this.hideShips) return;
    for (let i = 0; i < this.side.ships.length; i++) {
      const ship = this.side.ships[i];
      if (!ship.cells.length) continue;
      const xs = ship.cells.map(function (c) { return c.x; });
      const ys = ship.cells.map(function (c) { return c.y; });
      const minx = Math.min.apply(null, xs), maxx = Math.max.apply(null, xs);
      const miny = Math.min.apply(null, ys), maxy = Math.max.apply(null, ys);
      const m = cell * 0.14;
      const x0 = pad + minx * cell + m;
      const y0 = pad + miny * cell + m;
      const w = (maxx - minx + 1) * cell - m * 2;
      const h = (maxy - miny + 1) * cell - m * 2;
      const kind = ship.kind === "kraken" ? "kraken" : "ship";
      ctx.fillStyle = ship.sunk ? (kind === "kraken" ? "#4a1848" : "#5a241c") : (kind === "kraken" ? "#7b3cff" : "#d9c09a");
      ctx.strokeStyle = kind === "kraken" ? "#e8a" : "#6a4a28";
      ctx.lineWidth = 1.6;
      roundRect(ctx, x0, y0, w, h, Math.min(cell * 0.28, 10));
      ctx.fill();
      ctx.stroke();
      for (let j = 0; j < ship.cells.length; j++) {
        const c = ship.cells[j];
        const cx = pad + (c.x + 0.5) * cell;
        const cy = pad + (c.y + 0.5) * cell;
        if (!this.side.board[c.y][c.x].shot) {
          ctx.fillStyle = kind === "kraken" ? "#f5d" : "#4a9aaa";
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  };

  BoardView.prototype.drawCell = function (ctx, x, y, cl, px, py, cell) {
    const wave = Math.sin((x * 1.7 + y * 1.1) + this.time / 400) * 6;
    const water = (x + y) % 2 === 0 ? 18 + wave : 8 + wave;
    ctx.fillStyle = "rgb(" + (12 + water * 0.3) + "," + (90 + water) + "," + (120 + water) + ")";
    ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);

    const fogged = cl.fog && !cl.shot && !cl.revealed;
    const hideShip = this.hideShips && !cl.shot && !cl.revealed;
    const inkHide = this.inkTurns > 0 && cl.shot && cl.shipId == null && cl.typ !== "island";

    if (cl.typ === "island") {
      drawIsland(ctx, px, py, cell);
    } else if (!fogged && !hideShip && (cl.shipId != null) && !cl.shot && (this.hideShips && cl.revealed)) {
      const ship = findShipByCell(this.side, x, y);
      const kind = ship && ship.kind === "kraken" ? "kraken" : "ship";
      drawShipCell(ctx, px, py, cell, kind, false, true, shipLinks(this.side, x, y));
    }

    if (cl.shot && cl.typ === "mine") {
      drawMine(ctx, px, py, cell, true);
    } else if (cl.shot && cl.shipId != null) {
      const ship = findShipByCell(this.side, x, y);
      const kind = ship && ship.kind === "kraken" ? "kraken" : "ship";
      if (!hideShip) drawShipCell(ctx, px, py, cell, kind, true, false, shipLinks(this.side, x, y));
      if (ship && ship.sunk) drawSunkMark(ctx, px, py, cell);
      else drawHit(ctx, px, py, cell);
    } else if (cl.shot && cl.typ !== "island") {
      if (inkHide) drawInk(ctx, px, py, cell);
      else drawMiss(ctx, px, py, cell);
    } else if (cl.revealed && cl.typ === "mine" && !cl.shot) {
      drawMine(ctx, px, py, cell, false);
    } else if (fogged) {
      drawFog(ctx, px, py, cell, x, y, this.time);
    }

    ctx.strokeStyle = "rgba(8,30,50,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
  };

  function shipLinks(side, x, y) {
    const id = side.board[y][x].shipId;
    if (id == null) return { l: 0, r: 0, u: 0, d: 0 };
    const size = side.size;
    function same(cx, cy) {
      return B.inBounds(size, cx, cy) && side.board[cy][cx].shipId === id;
    }
    return { l: same(x - 1, y), r: same(x + 1, y), u: same(x, y - 1), d: same(x, y + 1) };
  }

  function findShipByCell(side, x, y) {
    const id = side.board[y][x].shipId;
    if (id == null) return null;
    for (let i = 0; i < side.ships.length; i++) if (side.ships[i].id === id) return side.ships[i];
    return null;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawIsland(ctx, px, py, cell) {
    ctx.fillStyle = "#8b6a3a";
    roundRect(ctx, px + 2, py + 2, cell - 4, cell - 4, 5);
    ctx.fill();
    ctx.fillStyle = "#c4a265";
    ctx.beginPath();
    ctx.arc(px + cell * 0.4, py + cell * 0.42, cell * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3e9a4a";
    ctx.beginPath();
    ctx.arc(px + cell * 0.62, py + cell * 0.38, cell * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawShipCell(ctx, px, py, cell, kind, hit, silhouette, links) {
    links = links || {};
    const m = cell * 0.14;
    const x0 = px + (links.l ? 0 : m);
    const y0 = py + (links.u ? 0 : m);
    const w = cell - (links.l ? 0 : m) - (links.r ? 0 : m);
    const h = cell - (links.u ? 0 : m) - (links.d ? 0 : m);
    const rad = links.l || links.r || links.u || links.d ? 4 : 6;
    if (silhouette) {
      ctx.fillStyle = "rgba(80,230,255,0.55)";
      ctx.strokeStyle = "#8ef7ff";
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      roundRect(ctx, x0, y0, w, h, rad);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    ctx.fillStyle = kind === "kraken" ? (hit ? "#5a2060" : "#7b3cff") : (hit ? "#6b2a22" : "#d9c09a");
    ctx.strokeStyle = kind === "kraken" ? "#e8a" : "#6a4a28";
    ctx.lineWidth = 1.5;
    roundRect(ctx, x0, y0, w, h, rad);
    ctx.fill();
    ctx.stroke();
    if (!hit) {
      ctx.fillStyle = kind === "kraken" ? "#f5d" : "#5aa";
      ctx.beginPath();
      ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHit(ctx, px, py, cell) {
    ctx.strokeStyle = "#ff3b1f";
    ctx.lineWidth = Math.max(2, cell * 0.1);
    ctx.beginPath();
    ctx.moveTo(px + cell * 0.25, py + cell * 0.25);
    ctx.lineTo(px + cell * 0.75, py + cell * 0.75);
    ctx.moveTo(px + cell * 0.75, py + cell * 0.25);
    ctx.lineTo(px + cell * 0.25, py + cell * 0.75);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,140,40,0.55)";
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSunkMark(ctx, px, py, cell) {
    ctx.fillStyle = "rgba(20,0,0,0.28)";
    ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
  }

  function drawMiss(ctx, px, py, cell) {
    ctx.fillStyle = "rgba(230,250,255,0.9)";
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(180,230,255,0.8)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.24, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawMine(ctx, px, py, cell, exploded) {
    const cx = px + cell * 0.5, cy = py + cell * 0.5, r = cell * 0.22;
    ctx.fillStyle = exploded ? "#333" : "#222";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#888";
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a) * r * 1.55, cy + Math.sin(a) * r * 1.55);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (!exploded) {
      ctx.fillStyle = "#eee";
      ctx.beginPath();
      ctx.arc(cx - r * 0.25, cy - r * 0.15, r * 0.18, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.25, cy - r * 0.15, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#ff9933";
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFog(ctx, px, py, cell, x, y, t) {
    ctx.fillStyle = "rgba(210,220,235,0.72)";
    ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    const ox = Math.sin(t / 500 + x) * 2;
    ctx.beginPath();
    ctx.arc(px + cell * 0.4 + ox, py + cell * 0.5, cell * 0.22, 0, Math.PI * 2);
    ctx.arc(px + cell * 0.65 - ox, py + cell * 0.48, cell * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawInk(ctx, px, py, cell) {
    ctx.fillStyle = "rgba(40,10,60,0.8)";
    ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    ctx.fillStyle = "rgba(90,30,130,0.6)";
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  const placeView = new BoardView($("canvas-place"));
  const playerView = new BoardView($("canvas-player"));
  const enemyView = new BoardView($("canvas-enemy"));
  playerView.hideShips = false;
  enemyView.hideShips = true;

  /* ---------- render loop ---------- */
  function loop(t) {
    if (app.screen === "place") placeView.draw(t);
    if (app.screen === "battle") {
      playerView.draw(t);
      enemyView.draw(t);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function resizeAll() {
    if (app.screen === "battle") {
      const shell = document.querySelector("#screen-battle .battle-shell");
      if (shell) {
        const hud = shell.querySelector(".hud");
        const boss = $("boss-bar-wrap");
        const status = $("battle-status");
        const heads = 28;
        const used = (hud ? hud.offsetHeight : 0)
          + (boss && boss.classList.contains("show") ? boss.offsetHeight + 8 : 0)
          + (status ? status.offsetHeight + 6 : 0)
          + heads + 36;
        const availH = Math.max(160, shell.clientHeight - used);
        playerView.resize(availH);
        enemyView.resize(availH);
        return;
      }
    }
    if (app.screen === "place") {
      const shell = document.querySelector("#screen-place .battle-shell");
      if (shell) {
        const hud = shell.querySelector(".hud");
        const dock = $("ship-dock");
        const status = $("place-status");
        const used = (hud ? hud.offsetHeight : 0) + (dock ? dock.offsetHeight : 0)
          + (status ? status.offsetHeight : 0) + 60;
        placeView.resize(Math.max(180, shell.clientHeight - used));
        return;
      }
    }
    placeView.resize();
    playerView.resize();
    enemyView.resize();
  }
  window.addEventListener("resize", resizeAll);

  /* ---------- title / menus ---------- */
  function setTitleBg() {
    $("screen-title").style.backgroundImage = "url('assets/title_screen.jpg')";
    $("btn-continue").classList.toggle("hidden", !(save.captain && save.unlocked >= 1 && save.introSeen));
    updateMuteBtn();
  }

  function updateMuteBtn() {
    $("btn-mute").textContent = save.muted ? "🔇" : "🔊";
    SFX.setMuted(save.muted);
  }

  $("btn-mute").addEventListener("click", function () {
    save.muted = !save.muted;
    writeSave();
    updateMuteBtn();
    if (!save.muted) SFX.click();
  });

  $("btn-play").addEventListener("click", function () {
    SFX.click();
    if (!save.captain) openCaptains(true);
    else if (!save.introSeen) playIntro();
    else openLevels();
  });

  $("btn-continue").addEventListener("click", function () {
    SFX.click();
    if (!save.captain) openCaptains(false);
    else openLevels();
  });

  $("btn-levels").addEventListener("click", function () {
    SFX.click();
    if (!save.captain) openCaptains(false);
    else openLevels();
  });

  $("btn-help").addEventListener("click", function () {
    SFX.click();
    const list = $("help-list");
    list.innerHTML = "";
    D.HELP.forEach(function (t) {
      const li = document.createElement("li");
      li.textContent = t;
      list.appendChild(li);
    });
    $("screen-help").style.backgroundImage = "url('assets/title_screen.jpg')";
    showScreen("help");
  });
  $("btn-help-ok").addEventListener("click", function () { SFX.click(); setTitleBg(); showScreen("title"); });

  $("btn-back").addEventListener("click", function () {
    SFX.click();
    if (app.screen === "place") {
      setTitleBg();
      openLevels();
      return;
    }
    setTitleBg();
    showScreen("title");
  });

  function openCaptains(thenIntro) {
    app._thenIntro = thenIntro;
    const grid = $("captain-grid");
    grid.innerHTML = "";
    Object.keys(D.CAPTAINS).forEach(function (id) {
      const c = D.CAPTAINS[id];
      const card = document.createElement("div");
      card.className = "card" + (save.captain === id ? " selected" : "");
      card.setAttribute("data-testid", "captain-" + id);
      card.innerHTML = "<img src=\"" + c.portrait + "\" alt=\"" + c.name + "\">" +
        "<h3>" + c.name + "</h3>" +
        "<div class=\"ability-tag\">" + c.abilityName + "</div>" +
        "<p>" + c.blurb + "</p>";
      card.addEventListener("click", function () {
        SFX.ui();
        save.captain = id;
        app.captain = c;
        writeSave();
        if (app._thenIntro && !save.introSeen) playIntro();
        else openLevels();
      });
      grid.appendChild(card);
    });
    $("screen-captain").style.backgroundImage = "url('assets/title_screen.jpg')";
    showScreen("captain");
  }

  function openLevels() {
    const grid = $("level-grid");
    grid.innerHTML = "";
    D.LEVELS.forEach(function (lv) {
      const locked = lv.id > save.unlocked;
      const card = document.createElement("div");
      card.className = "card level-card" + (locked ? " locked" : "");
      card.setAttribute("data-testid", "level-" + lv.id);
      card.innerHTML = "<div class=\"thumb\" style=\"background-image:url('" + lv.bg + "')\">" +
        (locked ? "🔒" : lv.id) + "</div>" +
        "<h3>" + lv.name + "</h3>" +
        "<p class=\"meta\">" + lv.subtitle + (save.completed.indexOf(lv.id) >= 0 ? " · ✓" : "") + "</p>";
      if (!locked) {
        card.addEventListener("click", function () {
          SFX.click();
          startLevel(lv.id);
        });
      }
      grid.appendChild(card);
    });
    $("screen-levels").style.backgroundImage = "url('assets/title_screen.jpg')";
    showScreen("levels");
  }

  /* ---------- story ---------- */
  function playStory(frames, bgFallback, onDone) {
    app.story = { frames: frames, i: 0, onDone: onDone, bgFallback: bgFallback };
    showStoryFrame();
    showScreen("story");
  }

  function showStoryFrame() {
    const st = app.story;
    const f = st.frames[st.i];
    if (!f) { st.onDone && st.onDone(); return; }
    const img = f.img || st.bgFallback || (app.level && app.level.bg) || "assets/title_screen.jpg";
    $("story-img").src = img;
    $("dialog-portrait").src = speakerPortrait(f.who);
    $("dialog-name").textContent = speakerName(f.who);
    $("dialog-text").textContent = f.text;
    $("btn-story-next").textContent = st.i === st.frames.length - 1 ? "Дальше" : "Дальше";
  }

  function storyNext() {
    SFX.click();
    if (!app.story) return;
    app.story.i++;
    if (app.story.i >= app.story.frames.length) {
      const done = app.story.onDone;
      app.story = null;
      if (done) done();
    } else showStoryFrame();
  }

  function storySkip() {
    SFX.click();
    if (!app.story) return;
    const done = app.story.onDone;
    app.story = null;
    if (done) done();
  }

  $("btn-story-next").addEventListener("click", storyNext);
  $("btn-story-skip").addEventListener("click", storySkip);

  function playIntro() {
    playStory(D.INTRO, "assets/story_intro1.jpg", function () {
      save.introSeen = true;
      writeSave();
      openLevels();
    });
  }

  /* ---------- placement ---------- */
  function copyIslands(fromBoard, toBoard) {
    const size = fromBoard.length;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (fromBoard[y][x].typ === "island") toBoard[y][x].typ = "island";
      }
    }
  }

  function startLevel(id) {
    const lv = D.LEVELS[id - 1];
    app.level = lv;
    app.captain = D.CAPTAINS[save.captain] || D.CAPTAINS.elya;
    const intro = lv.intro || [];
    playStory(intro, lv.bg, function () {
      beginPlacement();
    });
  }

  function beginPlacement() {
    const lv = app.level;
    app.enemy = B.buildSide(lv.size, lv.fleet, lv.islands, lv.mines, lv.fog, lv.boss ? lv.krakenLen : 0);
    app.player = { board: B.makeGrid(lv.size), ships: [], size: lv.size };
    copyIslands(app.enemy.board, app.player.board);
    app.placing = {
      original: lv.fleet.slice(),
      fleet: lv.fleet.slice(),
      index: 0,
      horz: true
    };
    placeView.setSide(app.player);
    placeView.hideShips = false;
    $("place-face").src = app.captain.portrait;
    $("place-title").textContent = lv.name + " — расстановка";
    $("screen-place").style.backgroundImage = "url('" + lv.bg + "')";
    renderDock();
    updateStartBtn();
    $("place-status").textContent = "Поставьте корабли. Они не должны касаться друг друга.";
    showScreen("place", lv.bg);
    setTimeout(resizeAll, 40);
  }

  function currentLen() {
    const p = app.placing;
    if (!p || p.index >= p.fleet.length) return 0;
    return p.fleet[p.index];
  }

  function renderDock() {
    const dock = $("ship-dock");
    dock.innerHTML = "";
    const p = app.placing;
    p.fleet.forEach(function (len, i) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "ship-chip" + (i === p.index ? " current" : "") + (i < p.index ? " done" : "");
      chip.textContent = D.shipName(len) + " (" + len + ")";
      if (i >= p.index) {
        chip.addEventListener("click", function () {
          if (i !== p.index) return;
          SFX.click();
        });
      }
      dock.appendChild(chip);
    });
  }

  function updateStartBtn() {
    const ready = app.placing && app.placing.index >= app.placing.fleet.length;
    $("btn-start").disabled = !ready;
  }

  function tryPlaceAt(x, y) {
    const p = app.placing;
    const len = currentLen();
    if (!len) return;
    const ship = B.placeShip(app.player.board, app.player.ships, x, y, len, p.horz, "ship");
    if (!ship) {
      $("place-status").textContent = "Сюда нельзя: край поля, остров или слишком близко к другому кораблю.";
      SFX.click();
      return;
    }
    SFX.ui();
    p.index++;
    renderDock();
    updateStartBtn();
    $("place-status").textContent = p.index >= p.fleet.length
      ? "Флот готов! Нажмите «В бой!»"
      : "Поставьте " + D.shipName(currentLen()) + " (" + currentLen() + " кл.).";
  }

  function pickupAt(x, y) {
    const cl = app.player.board[y][x];
    if (cl.shipId == null) return false;
    const ship = findShipByCell(app.player, x, y);
    if (!ship) return false;
    // put this length back as current, shift remaining
    B.removeShip(app.player.board, app.player.ships, ship.id);
    const remaining = app.placing.fleet.slice(app.placing.index);
    app.placing.fleet = [ship.len].concat(remaining);
    app.placing.index = 0;
    renderDock();
    updateStartBtn();
    $("place-status").textContent = "Корабль поднят. Поставьте его заново.";
    SFX.click();
    return true;
  }

  function autoPlacePlayer() {
    const p = app.placing;
    B.clearShips(app.player.board, app.player.ships);
    const lengths = p.original.slice();
    const ok = (function () {
      for (let t = 0; t < 60; t++) {
        B.clearShips(app.player.board, app.player.ships);
        let good = true;
        for (let i = 0; i < lengths.length; i++) {
          const len = lengths[i];
          let placed = false;
          for (let a = 0; a < 400; a++) {
            const horz = Math.random() < 0.5;
            const x = Math.floor(Math.random() * app.player.size);
            const y = Math.floor(Math.random() * app.player.size);
            if (B.placeShip(app.player.board, app.player.ships, x, y, len, horz, "ship")) {
              placed = true;
              break;
            }
          }
          if (!placed) { good = false; break; }
        }
        if (good) return true;
      }
      return false;
    })();
    if (!ok) {
      toast("Не удалось расставить автоматически. Попробуйте ещё раз.");
      return;
    }
    p.fleet = p.original.slice();
    p.index = p.fleet.length;
    renderDock();
    updateStartBtn();
    $("place-status").textContent = "Флот расставлен автоматически. Можно начать бой или переставить.";
    SFX.ui();
  }

  $("btn-rotate").addEventListener("click", function () {
    SFX.click();
    if (app.screen === "place" && app.placing) {
      app.placing.horz = !app.placing.horz;
      $("place-status").textContent = app.placing.horz ? "Горизонтально" : "Вертикально";
    }
    if (app.screen === "battle" && app.battle && app.battle.mode === "torpedo") {
      cycleTorpedoDir();
    }
  });
  $("btn-auto").addEventListener("click", function () { SFX.click(); autoPlacePlayer(); });
  $("btn-reset").addEventListener("click", function () {
    SFX.click();
    B.clearShips(app.player.board, app.player.ships);
    app.placing.fleet = app.placing.original.slice();
    app.placing.index = 0;
    renderDock();
    updateStartBtn();
    $("place-status").textContent = "Поле очищено. Ставьте корабли заново.";
  });
  $("btn-start").addEventListener("click", function () {
    if ($("btn-start").disabled) return;
    SFX.click();
    beginBattle();
  });

  function bindBoard(view, handlers) {
    const c = view.canvas;
    c.addEventListener("pointermove", function (ev) {
      const cell = view.cellAtEvent(ev);
      view.hover = cell;
      if (handlers.hover) handlers.hover(cell);
    });
    c.addEventListener("pointerleave", function () {
      view.hover = null;
      view.preview = null;
    });
    c.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      const cell = view.cellAtEvent(ev);
      if (cell && handlers.down) handlers.down(cell, ev);
    });
  }

  bindBoard(placeView, {
    hover: function (cell) {
      if (!app.placing || !cell) { placeView.preview = null; return; }
      const len = currentLen();
      if (!len) { placeView.preview = null; return; }
      const cells = B.shipCells(cell.x, cell.y, len, app.placing.horz);
      const ok = B.canPlace(app.player.board, cell.x, cell.y, len, app.placing.horz);
      placeView.preview = { cells: cells, ok: ok };
    },
    down: function (cell) {
      if (app.player.board[cell.y][cell.x].shipId != null) {
        pickupAt(cell.x, cell.y);
        return;
      }
      tryPlaceAt(cell.x, cell.y);
    }
  });

  window.addEventListener("keydown", function (ev) {
    if (ev.key === "r" || ev.key === "R" || ev.key === "к" || ev.key === "К") {
      if (app.screen === "place" && app.placing) {
        app.placing.horz = !app.placing.horz;
      } else if (app.screen === "battle" && app.battle && app.battle.mode === "torpedo") {
        cycleTorpedoDir();
      }
    }
    if (ev.key === "Enter" && app.screen === "place" && !$("btn-start").disabled) beginBattle();
    if ((ev.key === "Enter" || ev.key === " ") && app.screen === "story") {
      ev.preventDefault();
      storyNext();
    }
  });

  /* ---------- battle ---------- */
  function beginBattle() {
    const lv = app.level;
    // mines on player board after ships are down
    if (lv.mines) {
      // placeMines is internal; use a small clone via build? expose through shooting empty
      placePlayerMines(lv.mines);
    }
    app.ai = B.createAI(lv.ai);
    app.battle = {
      turn: "player",
      cooldown: 0,
      mode: null, // radar, torpedo, double
      shotsLeft: 1,
      tdx: 1,
      tdy: 0,
      turnN: 0,
      phase: 1,
      phase2Told: false,
      inkTurns: 0,
      krakenMax: lv.boss ? (lv.krakenLen || 5) : 0,
      tentacleEvery: 3,
      sinceTentacle: 0,
      sinceRegen: 0
    };
    playerView.setSide(app.player);
    enemyView.setSide(app.enemy);
    enemyView.inkTurns = 0;
    $("battle-face").src = app.captain.portrait;
    $("battle-title").textContent = lv.name;
    $("battle-hint").textContent = app.captain.abilityName + ": " + app.captain.abilityHint;
    $("screen-battle").style.backgroundImage = "url('" + lv.bg + "')";
    $("boss-bar-wrap").classList.toggle("show", !!lv.boss);
    $("enemy-title").textContent = lv.boss ? "Флот Капитана Кракена" : "Флот врага";
    updateAbilityBtn();
    updateBossBar();
    updateLegend();
    setBattleStatus("Ваш ход. Стреляйте по полю врага.");
    showScreen("battle", lv.bg);
    setTimeout(resizeAll, 40);
  }

  function placePlayerMines(count) {
    const board = app.player.board;
    const size = app.player.size;
    let placed = 0, guard = 0;
    while (placed < count && guard < 500) {
      guard++;
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const cl = board[y][x];
      if (cl.typ !== "water" || cl.shipId != null) continue;
      let near = false;
      B.neighbors8(x, y).forEach(function (n) {
        if (B.inBounds(size, n.x, n.y) && board[n.y][n.x].typ === "mine") near = true;
      });
      if (near) continue;
      cl.typ = "mine";
      placed++;
    }
  }

  function updateLegend() {
    const el = $("enemy-legend");
    el.innerHTML = "";
    const groups = {};
    app.enemy.ships.forEach(function (s) {
      const key = (s.kind === "kraken" ? "k" : "s") + s.len;
      if (!groups[key]) groups[key] = { len: s.len, kind: s.kind, total: 0, sunk: 0 };
      groups[key].total++;
      if (s.sunk) groups[key].sunk++;
    });
    Object.keys(groups).sort().forEach(function (k) {
      const g = groups[k];
      const span = document.createElement("span");
      span.textContent = D.shipName(g.len, g.kind) + " " + (g.total - g.sunk) + "/" + g.total;
      if (g.sunk === g.total) span.style.opacity = "0.45";
      el.appendChild(span);
    });
  }

  function updateBossBar() {
    if (!app.level || !app.level.boss) return;
    const k = B.livingKrakenHits(app.enemy);
    $("boss-hp-label").textContent = k.hp + " / " + k.max;
    $("boss-hp-bar").style.width = Math.round((k.hp / k.max) * 100) + "%";
    if (k.hp * 2 <= k.max && app.battle.phase === 1) {
      app.battle.phase = 2;
      app.battle.tentacleEvery = 2;
    }
  }

  function setBattleStatus(t) {
    $("battle-status").textContent = t;
  }

  function updateAbilityBtn() {
    const btn = $("btn-ability");
    const b = app.battle;
    const cap = app.captain;
    btn.classList.toggle("active", !!(b && b.mode));
    btn.classList.toggle("ready", !!(b && b.cooldown <= 0 && !b.mode));
    const cd = b ? b.cooldown : 0;
    btn.innerHTML = cap.abilityName + (cd > 0 ? "<span class=\"cd-pip\">(" + cd + ")</span>" : "<span class=\"cd-pip\">готово</span>");
    btn.disabled = cd > 0 && !b.mode;
    const dirBtn = $("btn-torpedo-dir");
    if (dirBtn) dirBtn.classList.toggle("hidden", !(b && b.mode === "torpedo"));
  }

  function cycleTorpedoDir() {
    const b = app.battle;
    const dirs = B.DIRS4;
    let i = dirs.findIndex(function (d) { return d.x === b.tdx && d.y === b.tdy; });
    i = (i + 1) % dirs.length;
    b.tdx = dirs[i].x;
    b.tdy = dirs[i].y;
    toast("Торпеда: " + dirName(b.tdx, b.tdy));
  }

  function dirName(dx, dy) {
    if (dx === 1) return "вправо";
    if (dx === -1) return "влево";
    if (dy === 1) return "вниз";
    return "вверх";
  }

  $("btn-ability").addEventListener("click", function () {
    if (app.busy || !app.battle || app.battle.turn !== "player") return;
    SFX.click();
    const b = app.battle;
    if (b.mode === "double" && b.shotsLeft < 2) return;
    if (b.mode) {
      b.mode = null;
      enemyView.preview = null;
      updateAbilityBtn();
      setBattleStatus("Умение отменено. Стреляйте как обычно.");
      return;
    }
    if (b.cooldown > 0) {
      toast("Умение перезаряжается: " + b.cooldown);
      return;
    }
    const typ = app.captain.ability;
    if (typ === "scout") {
      useScout();
      return;
    }
    b.mode = typ;
    if (typ === "double") b.shotsLeft = 2;
    updateAbilityBtn();
    if (typ === "radar") setBattleStatus("Радар: выберите центр области 3×3.");
    if (typ === "torpedo") setBattleStatus("Торпеда: выберите клетку. Поворот — кнопка «Повернуть» или R. Сейчас: " + dirName(b.tdx, b.tdy) + ".");
    if (typ === "double") setBattleStatus("Двойной залп: сделайте два выстрела.");
  });

  $("btn-torpedo-dir").addEventListener("click", function () {
    if (!app.battle || app.battle.mode !== "torpedo") return;
    SFX.click();
    cycleTorpedoDir();
    setBattleStatus("Торпеда: направление " + dirName(app.battle.tdx, app.battle.tdy) + ".");
  });

  bindBoard(enemyView, {
    hover: function (cell) {
      if (!app.battle || !cell || app.battle.turn !== "player") { enemyView.preview = null; return; }
      const b = app.battle;
      if (b.mode === "radar") {
        const cells = [];
        for (let y = cell.y - 1; y <= cell.y + 1; y++) {
          for (let x = cell.x - 1; x <= cell.x + 1; x++) cells.push({ x: x, y: y });
        }
        enemyView.preview = { cells: cells, ok: true };
      } else if (b.mode === "torpedo") {
        const cells = B.lineCells(cell.x, cell.y, b.tdx, b.tdy, 3, app.enemy.size);
        enemyView.preview = { cells: cells, ok: cells.length > 0 };
      } else {
        enemyView.preview = null;
      }
    },
    down: function (cell) {
      if (app.busy || !app.battle || app.battle.turn !== "player") return;
      playerAction(cell);
    }
  });

  async function playerAction(cell) {
    const b = app.battle;
    const cl = app.enemy.board[cell.y][cell.x];
    if (b.mode === "radar") {
      await useRadar(cell.x, cell.y);
      return;
    }
    if (b.mode === "torpedo") {
      await useTorpedo(cell.x, cell.y);
      return;
    }
    if (cl.typ === "island") {
      toast("Это остров. Стрелять по скалам бесполезно.");
      return;
    }
    if (cl.shot) {
      toast("Сюда уже стреляли.");
      return;
    }
    app.busy = true;
    if (b.mode === "double" && b.shotsLeft === 2) {
      b.cooldown = app.captain.cooldown;
    }
    SFX.shot();
    const res = B.applyShot(app.enemy, cell.x, cell.y);
    await playResult(enemyView, res, true);
    if (b.mode === "double") {
      b.shotsLeft--;
      if (b.shotsLeft > 0 && !B.allSunk(app.enemy.ships)) {
        updateLegend();
        updateBossBar();
        updateAbilityBtn();
        setBattleStatus("Второй выстрел!");
        app.busy = false;
        return;
      }
      b.mode = null;
    }
    updateLegend();
    updateBossBar();
    if (await checkVictory()) return;
    await endPlayerTurn();
  }

  async function useRadar(x, y) {
    app.busy = true;
    const b = app.battle;
    b.mode = null;
    b.cooldown = app.captain.cooldown;
    updateAbilityBtn();
    const cells = B.revealArea(app.enemy, x, y, 1);
    SFX.radar();
    enemyView.burst(x, y, "radar");
    cells.forEach(function (c) { enemyView.flashes.push({ x: c.x, y: c.y, typ: "radar", life: 1 }); });
    const ships = cells.filter(function (c) { return c.ship; }).length;
    setBattleStatus(ships ? "Радар нашёл палубы: " + ships + "." : "Радар: в этом квадрате пусто.");
    await delay(700);
    if (await checkVictory()) return;
    await endPlayerTurn();
  }

  async function useTorpedo(x, y) {
    const b = app.battle;
    const cells = B.lineCells(x, y, b.tdx, b.tdy, 3, app.enemy.size);
    app.busy = true;
    b.mode = null;
    b.cooldown = app.captain.cooldown;
    updateAbilityBtn();
    SFX.shot();
    setBattleStatus("Торпеда пошла!");
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const cl = app.enemy.board[c.y][c.x];
      if (cl.typ === "island") continue;
      if (cl.shot) continue;
      const res = B.applyShot(app.enemy, c.x, c.y);
      await playResult(enemyView, res, true);
      await delay(200);
    }
    updateLegend();
    updateBossBar();
    if (await checkVictory()) return;
    await endPlayerTurn();
  }

  async function useScout() {
    app.busy = true;
    app.battle.mode = null;
    app.battle.cooldown = app.captain.cooldown;
    updateAbilityBtn();
    const pick = B.revealRandomShipCell(app.enemy);
    SFX.scout();
    if (!pick) {
      setBattleStatus("Мурзик ничего нового не нашёл.");
      await delay(500);
      await endPlayerTurn();
      return;
    }
    enemyView.burst(pick.x, pick.y, "scout");
    const letter = D.LETTERS[pick.x] + (pick.y + 1);
    setBattleStatus("Мурзик нашёл корабль в клетке " + letter + "!");
    toast("Мурзик: " + letter);
    await delay(800);
    await endPlayerTurn();
  }

  async function playResult(view, res, isEnemyBoard) {
    if (!res || !res.ok) return;
    if (res.result === "miss") {
      view.burst(res.x, res.y, "miss");
      SFX.splash();
      if (isEnemyBoard) setBattleStatus("Мимо! Всплеск.");
      else setBattleStatus("Враг промахнулся.");
    } else if (res.result === "hit") {
      view.burst(res.x, res.y, "hit");
      SFX.hit();
      const name = res.ship ? D.shipName(res.ship.len, res.ship.kind) : "корабль";
      if (isEnemyBoard) setBattleStatus(res.ship && res.ship.kind === "kraken" ? "Попадание по Кракену!" : "Ранили корабль! (" + name + ")");
      else setBattleStatus("Наш " + name + " ранен!");
    } else if (res.result === "sunk") {
      view.burst(res.x, res.y, "sink");
      res.ship.cells.forEach(function (c) { view.burst(c.x, c.y, "sink"); });
      SFX.sink();
      const name = D.shipName(res.ship.len, res.ship.kind);
      if (isEnemyBoard) setBattleStatus(res.ship.kind === "kraken" ? "Тело Кракена потоплено!" : "Потоплен " + name + "!");
      else setBattleStatus("Наш " + name + " потоплен!");
    } else if (res.result === "mine") {
      view.burst(res.x, res.y, "boom");
      SFX.boom();
      setBattleStatus(isEnemyBoard ? "Мина! Взрыв по соседним клеткам." : "Мина на нашем поле!");
      if (res.extra) {
        for (let i = 0; i < res.extra.length; i++) {
          await delay(160);
          await playResult(view, res.extra[i], isEnemyBoard);
        }
      }
    }
    await delay(280);
  }

  async function endPlayerTurn() {
    if (B.allSunk(app.enemy.ships)) {
      await checkVictory();
      return;
    }
    app.battle.turn = "ai";
    updateAbilityBtn();
    await delay(450);
    await aiTurn();
  }

  async function aiTurn() {
    const b = app.battle;
    const lv = app.level;

    if (lv.boss) {
      b.sinceTentacle++;
      if (b.phase === 2) b.sinceRegen++;
      if (b.inkTurns > 0) {
        b.inkTurns--;
        enemyView.inkTurns = b.inkTurns;
      }
      if (b.phase === 2 && !b.phase2Told) {
        b.phase2Told = true;
        toast(lv.phase2 ? lv.phase2.text : "Кракен в ярости!");
        SFX.tentacle();
        await delay(700);
      }
      if (b.phase === 2 && b.sinceRegen >= 3) {
        b.sinceRegen = 0;
        const rep = B.repairOneHit(app.enemy);
        if (rep) {
          SFX.ui();
          enemyView.burst(rep.x, rep.y, "repair");
          setBattleStatus("Кракен чинит корабль!");
          toast("Корабль Кракена восстановлен на одну палубу.");
          updateLegend();
          updateBossBar();
          await delay(600);
        }
      }
      if (b.phase === 2 && b.inkTurns <= 0 && b.turnN > 0 && b.turnN % 4 === 0) {
        b.inkTurns = 2;
        enemyView.inkTurns = b.inkTurns;
        SFX.ink();
        setBattleStatus("Чернильный туман! Промахи на поле врага скрыты.");
        toast("Чернила Кракена!");
        await delay(500);
      }
      if (b.sinceTentacle >= b.tentacleEvery) {
        b.sinceTentacle = 0;
        await tentacleStrike();
        if (B.allSunk(app.player.ships)) {
          finishBattle(false);
          return;
        }
      }
    }

    const target = app.ai.pick(app.player.board);
    if (!target) {
      await afterAiShot();
      return;
    }
    SFX.shot();
    const res = B.applyShot(app.player, target.x, target.y);
    app.ai.notify(res, app.player.board);
    await playResult(playerView, res, false);
    if (res.extra) {
      res.extra.forEach(function (ex) { app.ai.notify(ex, app.player.board); });
    }
    await afterAiShot();
  }

  async function tentacleStrike() {
    const count = app.battle.phase === 2 ? 4 : 3;
    const origin = B.pickTentacleOrigin(app.player.board);
    const cells = B.tentaclePattern(origin.x, origin.y, app.player.size, count);
    SFX.tentacle();
    setBattleStatus("Капитан Кракен бьёт щупальцем!");
    toast("Щупальце Кракена!");
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const cl = app.player.board[c.y][c.x];
      playerView.burst(c.x, c.y, "tentacle");
      if (cl.typ === "island" || cl.shot) continue;
      const res = B.applyShot(app.player, c.x, c.y);
      app.ai.notify(res, app.player.board);
      await playResult(playerView, res, false);
    }
  }

  async function afterAiShot() {
    if (B.allSunk(app.player.ships)) {
      finishBattle(false);
      return;
    }
    const b = app.battle;
    b.turn = "player";
    b.turnN++;
    if (b.cooldown > 0) b.cooldown--;
    updateAbilityBtn();
    setBattleStatus("Ваш ход.");
    app.busy = false;
  }

  async function checkVictory() {
    if (!B.allSunk(app.enemy.ships)) return false;
    finishBattle(true);
    return true;
  }

  function finishBattle(won) {
    app.busy = true;
    app.battle.turn = "done";
    if (won) {
      SFX.win();
      if (save.unlocked < app.level.id + 1 && app.level.id < D.LEVELS.length) {
        save.unlocked = app.level.id + 1;
      }
      if (app.level.id === D.LEVELS.length) save.unlocked = D.LEVELS.length;
      if (save.completed.indexOf(app.level.id) < 0) save.completed.push(app.level.id);
      writeSave();
      $("result-img").src = app.level.boss ? "assets/portrait_kraken.jpg" : app.captain.portrait;
      $("result-title").textContent = "Победа!";
      $("result-text").textContent = app.level.boss
        ? "Капитан Кракен сдался. Четыре капитана победили!"
        : "Флот врага потоплен. Уровень «" + app.level.name + "» пройден!";
      $("btn-result-next").classList.remove("hidden");
      $("btn-result-next").textContent = app.level.boss ? "Финал" : (app.level.id < D.LEVELS.length ? "Дальше" : "Финал");
      $("screen-result").style.backgroundImage = "url('" + app.level.bg + "')";
      showScreen("result", app.level.bg);
    } else {
      SFX.lose();
      $("result-img").src = app.captain.portrait;
      $("result-title").textContent = "Флот потоплен";
      $("result-text").textContent = "Капитаны не сдаются! Попробуйте ещё раз — или смените умение.";
      $("btn-result-next").classList.add("hidden");
      $("screen-result").style.backgroundImage = "url('" + app.level.bg + "')";
      showScreen("result", app.level.bg);
    }
    app.busy = false;
  }

  $("btn-result-next").addEventListener("click", function () {
    SFX.click();
    if (app.level && app.level.boss) {
      playStory(D.FINALE, "assets/story_finale.jpg", function () {
        setTitleBg();
        showScreen("title");
      });
      return;
    }
    const after = (app.level && app.level.victory) || [];
    playStory(after, app.level.bg, function () {
      const next = app.level.id + 1;
      if (next <= D.LEVELS.length) startLevel(next);
      else openLevels();
    });
  });
  $("btn-result-retry").addEventListener("click", function () {
    SFX.click();
    if (app.level) beginPlacement();
  });
  $("btn-result-menu").addEventListener("click", function () {
    SFX.click();
    setTitleBg();
    showScreen("title");
  });

  /* ---------- boot ---------- */
  function preload() {
    const urls = [
      "assets/title_screen.jpg",
      "assets/portrait_elya.jpg", "assets/portrait_dev.jpg",
      "assets/portrait_tim.jpg", "assets/portrait_kisulya.jpg",
      "assets/portrait_kraken.jpg",
      "assets/bg_harbor.jpg", "assets/bg_fog.jpg", "assets/bg_reef.jpg",
      "assets/bg_mines.jpg", "assets/bg_boss.jpg",
      "assets/story_intro1.jpg", "assets/story_intro2.jpg",
      "assets/story_intro3.jpg", "assets/story_finale.jpg"
    ];
    urls.forEach(function (u) { const i = new Image(); i.src = u; });
  }

  function applyDebugParams() {
    try {
      const q = new URLSearchParams(location.search);
      if (q.get("unlock") === "1") {
        save.unlocked = D.LEVELS.length;
        writeSave();
      }
      if (q.get("captain") && D.CAPTAINS[q.get("captain")]) {
        save.captain = q.get("captain");
        app.captain = D.CAPTAINS[save.captain];
        writeSave();
      }
      const lv = parseInt(q.get("level"), 10);
      if (lv >= 1 && lv <= D.LEVELS.length) {
        if (!save.captain) {
          save.captain = "elya";
          app.captain = D.CAPTAINS.elya;
        }
        save.introSeen = true;
        writeSave();
        startLevel(lv);
        return true;
      }
    } catch (e) {}
    return false;
  }

  document.addEventListener("pointerdown", function () { SFX.resume(); }, { once: false });

  preload();
  setTitleBg();
  showScreen("title", "assets/title_screen.jpg");
  if (!applyDebugParams()) {
    showScreen("title", "assets/title_screen.jpg");
  }
})();
