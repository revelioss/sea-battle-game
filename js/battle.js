/* Battleship rules, placement, shooting, AI, boss helpers */
(function (global) {
  const DIRS4 = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 }
  ];

  function cell() {
    return {
      shipId: null,
      typ: "water",
      shot: false,
      revealed: false,
      fog: false
    };
  }

  function makeGrid(size) {
    const g = [];
    for (let y = 0; y < size; y++) {
      g[y] = [];
      for (let x = 0; x < size; x++) g[y][x] = cell();
    }
    return g;
  }

  function inBounds(size, x, y) {
    return x >= 0 && y >= 0 && x < size && y < size;
  }

  function neighbors8(x, y) {
    const r = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx || dy) r.push({ x: x + dx, y: y + dy });
      }
    }
    return r;
  }

  function shipCells(x, y, len, horz) {
    const cells = [];
    for (let i = 0; i < len; i++) {
      cells.push(horz ? { x: x + i, y: y } : { x: x, y: y + i });
    }
    return cells;
  }

  function canPlace(board, x, y, len, horz, ignoreId) {
    const size = board.length;
    const cells = shipCells(x, y, len, horz);
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!inBounds(size, c.x, c.y)) return false;
      const cl = board[c.y][c.x];
      if (cl.typ === "island" || cl.typ === "mine") return false;
      if (cl.shipId != null && cl.shipId !== ignoreId) return false;
    }
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const nbs = neighbors8(c.x, c.y);
      for (let j = 0; j < nbs.length; j++) {
        const n = nbs[j];
        if (!inBounds(size, n.x, n.y)) continue;
        let self = false;
        for (let k = 0; k < cells.length; k++) {
          if (cells[k].x === n.x && cells[k].y === n.y) {
            self = true;
            break;
          }
        }
        if (self) continue;
        const cl = board[n.y][n.x];
        if (cl.shipId != null && cl.shipId !== ignoreId) return false;
      }
    }
    return true;
  }

  function placeShip(board, ships, x, y, len, horz, kind) {
    kind = kind || "ship";
    if (!canPlace(board, x, y, len, horz)) return null;
    let id = 1;
    for (let i = 0; i < ships.length; i++) if (ships[i].id >= id) id = ships[i].id + 1;
    const cells = shipCells(x, y, len, horz);
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      board[c.y][c.x].shipId = id;
      if (kind === "kraken") board[c.y][c.x].typ = "kraken";
    }
    const ship = { id: id, len: len, cells: cells, hits: 0, sunk: false, kind: kind };
    ships.push(ship);
    return ship;
  }

  function clearShips(board, ships) {
    const size = board.length;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (board[y][x].shipId != null) {
          board[y][x].shipId = null;
          if (board[y][x].typ === "kraken") board[y][x].typ = "water";
        }
      }
    }
    ships.length = 0;
  }

  function removeShip(board, ships, id) {
    const idx = ships.findIndex(function (s) { return s.id === id; });
    if (idx < 0) return;
    const ship = ships[idx];
    for (let i = 0; i < ship.cells.length; i++) {
      const c = ship.cells[i];
      board[c.y][c.x].shipId = null;
      if (board[c.y][c.x].typ === "kraken") board[c.y][c.x].typ = "water";
    }
    ships.splice(idx, 1);
  }

  function placeIslands(board, count) {
    const size = board.length;
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 400) {
      guard++;
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      if (board[y][x].typ !== "water") continue;
      // avoid crowding the edges too much in tiny boards
      board[y][x].typ = "island";
      placed++;
    }
  }

  function placeMines(board, count) {
    const size = board.length;
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 500) {
      guard++;
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const cl = board[y][x];
      if (cl.typ !== "water" || cl.shipId != null) continue;
      // don't put mines adjacent to other mines
      let nearMine = false;
      const nbs = neighbors8(x, y);
      for (let i = 0; i < nbs.length; i++) {
        const n = nbs[i];
        if (inBounds(size, n.x, n.y) && board[n.y][n.x].typ === "mine") nearMine = true;
      }
      if (nearMine) continue;
      cl.typ = "mine";
      placed++;
    }
  }

  function tryPlaceFleet(board, ships, fleet, krakenLen) {
    const sizes = fleet.slice().sort(function (a, b) { return b - a; });
    if (krakenLen) sizes.unshift(krakenLen);
    for (let i = 0; i < sizes.length; i++) {
      const len = sizes[i];
      const kind = krakenLen && i === 0 ? "kraken" : "ship";
      let ok = false;
      for (let attempt = 0; attempt < 500; attempt++) {
        const horz = Math.random() < 0.5;
        const size = board.length;
        const x = Math.floor(Math.random() * size);
        const y = Math.floor(Math.random() * size);
        if (placeShip(board, ships, x, y, len, horz, kind)) {
          ok = true;
          break;
        }
      }
      if (!ok) return false;
    }
    return true;
  }

  function buildSide(size, fleet, islands, mines, fog, krakenLen) {
    for (let t = 0; t < 80; t++) {
      const board = makeGrid(size);
      const ships = [];
      placeIslands(board, islands || 0);
      if (!tryPlaceFleet(board, ships, fleet, krakenLen)) continue;
      placeMines(board, mines || 0);
      if (fog) {
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) board[y][x].fog = true;
        }
      }
      return { board: board, ships: ships, size: size };
    }
    // last-resort: fewer islands
    const board = makeGrid(size);
    const ships = [];
    if (!tryPlaceFleet(board, ships, fleet, krakenLen)) {
      // place whatever we can, no adjacency as fallback already retried
      console.warn("Fleet placement fallback");
    }
    placeMines(board, mines || 0);
    if (fog) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) board[y][x].fog = true;
      }
    }
    return { board: board, ships: ships, size: size };
  }

  function findShip(ships, id) {
    for (let i = 0; i < ships.length; i++) if (ships[i].id === id) return ships[i];
    return null;
  }

  function markAroundSunk(side, ship) {
    const size = side.size;
    for (let i = 0; i < ship.cells.length; i++) {
      const nbs = neighbors8(ship.cells[i].x, ship.cells[i].y);
      for (let j = 0; j < nbs.length; j++) {
        const n = nbs[j];
        if (!inBounds(size, n.x, n.y)) continue;
        const cl = side.board[n.y][n.x];
        if (cl.typ === "island") continue;
        if (cl.shipId != null) continue;
        if (!cl.shot) {
          cl.shot = true;
          cl.fog = false;
          cl.revealed = true;
        }
      }
    }
  }

  function clearFogAround(side, x, y) {
    const size = side.size;
    side.board[y][x].fog = false;
    const nbs = neighbors8(x, y);
    for (let i = 0; i < nbs.length; i++) {
      const n = nbs[i];
      if (inBounds(size, n.x, n.y)) side.board[n.y][n.x].fog = false;
    }
  }

  function applyShot(side, x, y, opts) {
    opts = opts || {};
    const size = side.size;
    if (!inBounds(size, x, y)) return { ok: false, reason: "bounds" };
    const cl = side.board[y][x];
    if (cl.typ === "island") return { ok: false, reason: "island" };
    if (cl.shot && !opts.force) return { ok: false, reason: "shot" };
    cl.shot = true;
    cl.fog = false;
    cl.revealed = true;
    clearFogAround(side, x, y);

    if (cl.typ === "mine") {
      const extra = explodeMine(side, x, y);
      return { ok: true, result: "mine", x: x, y: y, extra: extra };
    }
    if (cl.shipId != null) {
      const ship = findShip(side.ships, cl.shipId);
      if (!ship) return { ok: true, result: "miss", x: x, y: y };
      // recount hits from cells (safer with regen)
      let hits = 0;
      for (let i = 0; i < ship.cells.length; i++) {
        const c = ship.cells[i];
        if (side.board[c.y][c.x].shot) hits++;
      }
      ship.hits = hits;
      if (ship.hits >= ship.len) {
        ship.sunk = true;
        markAroundSunk(side, ship);
        return { ok: true, result: "sunk", x: x, y: y, ship: ship };
      }
      return { ok: true, result: "hit", x: x, y: y, ship: ship };
    }
    return { ok: true, result: "miss", x: x, y: y };
  }

  function explodeMine(side, x, y) {
    const size = side.size;
    const extra = [];
    // plus shape (not diagonals) — kid-readable
    const cross = [
      { x: x + 1, y: y },
      { x: x - 1, y: y },
      { x: x, y: y + 1 },
      { x: x, y: y - 1 }
    ];
    for (let i = 0; i < cross.length; i++) {
      const n = cross[i];
      if (!inBounds(size, n.x, n.y)) continue;
      const cl = side.board[n.y][n.x];
      if (cl.typ === "island") continue;
      if (cl.shot) continue;
      const res = applyShot(side, n.x, n.y, { force: false });
      if (res.ok) extra.push(res);
    }
    return extra;
  }

  function allSunk(ships) {
    if (!ships.length) return false;
    for (let i = 0; i < ships.length; i++) if (!ships[i].sunk) return false;
    return true;
  }

  function remainingShips(ships) {
    return ships.filter(function (s) { return !s.sunk; }).length;
  }

  function revealArea(side, cx, cy, radius) {
    const size = side.size;
    const revealed = [];
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (!inBounds(size, x, y)) continue;
        const cl = side.board[y][x];
        if (cl.typ === "island") continue;
        cl.revealed = true;
        cl.fog = false;
        revealed.push({ x: x, y: y, ship: cl.shipId != null, typ: cl.typ, shot: cl.shot });
      }
    }
    return revealed;
  }

  function revealRandomShipCell(side) {
    const candidates = [];
    for (let i = 0; i < side.ships.length; i++) {
      const ship = side.ships[i];
      if (ship.sunk) continue;
      for (let j = 0; j < ship.cells.length; j++) {
        const c = ship.cells[j];
        const cl = side.board[c.y][c.x];
        if (!cl.shot && !cl.revealed) candidates.push(c);
      }
    }
    // if all remaining are already revealed, still pick an unshot ship cell
    if (!candidates.length) {
      for (let i = 0; i < side.ships.length; i++) {
        const ship = side.ships[i];
        if (ship.sunk) continue;
        for (let j = 0; j < ship.cells.length; j++) {
          const c = ship.cells[j];
          const cl = side.board[c.y][c.x];
          if (!cl.shot) candidates.push(c);
        }
      }
    }
    if (!candidates.length) return null;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const cl = side.board[pick.y][pick.x];
    cl.revealed = true;
    cl.fog = false;
    return pick;
  }

  function lineCells(x, y, dx, dy, len, size) {
    const cells = [];
    for (let i = 0; i < len; i++) {
      const cx = x + dx * i;
      const cy = y + dy * i;
      if (!inBounds(size, cx, cy)) break;
      cells.push({ x: cx, y: cy });
    }
    return cells;
  }

  function createAI(difficulty) {
    return {
      difficulty: difficulty || "easy",
      queue: [],
      hits: [],
      tried: {},
      key: function (x, y) { return x + "," + y; },
      remember: function (x, y) { this.tried[this.key(x, y)] = true; },
      wasTried: function (x, y) { return !!this.tried[this.key(x, y)]; },
      addTarget: function (x, y, size, board) {
        if (!inBounds(size, x, y)) return;
        if (this.wasTried(x, y)) return;
        const cl = board[y][x];
        if (cl.shot || cl.typ === "island") return;
        const k = this.key(x, y);
        for (let i = 0; i < this.queue.length; i++) {
          if (this.queue[i].x === x && this.queue[i].y === y) return;
        }
        this.queue.push({ x: x, y: y });
      },
      rebuildQueue: function (board) {
        const size = board.length;
        this.queue = [];
        for (let i = 0; i < this.hits.length; i++) {
          const h = this.hits[i];
          for (let d = 0; d < DIRS4.length; d++) {
            this.addTarget(h.x + DIRS4[d].x, h.y + DIRS4[d].y, size, board);
          }
        }
        this.prioritizeLine(board);
      },
      prioritizeLine: function (board) {
        if (this.hits.length < 2) return;
        // if two hits share a row or col, put extensions first
        const size = board.length;
        for (let i = 0; i < this.hits.length; i++) {
          for (let j = i + 1; j < this.hits.length; j++) {
            const a = this.hits[i];
            const b = this.hits[j];
            if (a.y === b.y) {
              const y = a.y;
              const xs = [a.x, b.x].sort(function (p, q) { return p - q; });
              this.addTarget(xs[0] - 1, y, size, board);
              this.addTarget(xs[1] + 1, y, size, board);
              // move those to front
              this.queue.sort(function (t) {
                return t.y === y && (t.x === xs[0] - 1 || t.x === xs[1] + 1) ? -1 : 1;
              });
            } else if (a.x === b.x) {
              const x = a.x;
              const ys = [a.y, b.y].sort(function (p, q) { return p - q; });
              this.addTarget(x, ys[0] - 1, size, board);
              this.addTarget(x, ys[1] + 1, size, board);
            }
          }
        }
      },
      pickRandom: function (board, parity) {
        const size = board.length;
        const list = [];
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const cl = board[y][x];
            if (cl.shot || cl.typ === "island") continue;
            if (this.wasTried(x, y)) continue;
            if (parity && (x + y) % 2 !== 0) continue;
            list.push({ x: x, y: y });
          }
        }
        if (!list.length && parity) return this.pickRandom(board, false);
        if (!list.length) return null;
        return list[Math.floor(Math.random() * list.length)];
      },
      pick: function (board) {
        const size = board.length;
        this.queue = this.queue.filter(function (t) {
          if (!inBounds(size, t.x, t.y)) return false;
          const cl = board[t.y][t.x];
          return !cl.shot && cl.typ !== "island";
        }.bind(this));
        this.prioritizeLine(board);
        if (this.difficulty !== "easy" && this.queue.length) {
          return this.queue.shift();
        }
        const useParity = this.difficulty === "hard" && !this.hits.length;
        return this.pickRandom(board, useParity);
      },
      notify: function (res, board) {
        if (!res || !res.ok) return;
        this.remember(res.x, res.y);
        if (res.result === "hit") {
          this.hits.push({ x: res.x, y: res.y });
          this.rebuildQueue(board);
        } else if (res.result === "sunk" && res.ship) {
          const cells = res.ship.cells;
          this.hits = this.hits.filter(function (h) {
            for (let i = 0; i < cells.length; i++) {
              if (cells[i].x === h.x && cells[i].y === h.y) return false;
            }
            return true;
          });
          this.rebuildQueue(board);
        } else if (res.result === "mine" && res.extra) {
          for (let i = 0; i < res.extra.length; i++) this.notify(res.extra[i], board);
        }
      }
    };
  }

  function repairOneHit(side) {
    // repair a hit cell of a not-yet-sunk ship (prefer kraken)
    const pools = [[], []];
    for (let i = 0; i < side.ships.length; i++) {
      const ship = side.ships[i];
      if (ship.sunk) continue;
      for (let j = 0; j < ship.cells.length; j++) {
        const c = ship.cells[j];
        const cl = side.board[c.y][c.x];
        if (cl.shot && cl.shipId === ship.id) {
          (ship.kind === "kraken" ? pools[0] : pools[1]).push({ ship: ship, cell: c });
        }
      }
    }
    const pool = pools[0].length ? pools[0] : pools[1];
    if (!pool.length) return null;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const cl = side.board[pick.cell.y][pick.cell.x];
    cl.shot = false;
    // keep revealed so player remembers
    cl.revealed = true;
    pick.ship.hits = Math.max(0, pick.ship.hits - 1);
    pick.ship.sunk = false;
    return { x: pick.cell.x, y: pick.cell.y, ship: pick.ship };
  }

  function tentaclePattern(cx, cy, size, count) {
    // claw: center plus nearby cells
    const all = [{ x: cx, y: cy }];
    const offsets = [
      { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
      { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 },
      { x: 2, y: 0 }, { x: 0, y: 2 }
    ];
    for (let i = 0; i < offsets.length; i++) {
      all.push({ x: cx + offsets[i].x, y: cy + offsets[i].y });
    }
    const cells = [];
    const seen = {};
    for (let i = 0; i < all.length && cells.length < count; i++) {
      const c = all[i];
      if (!inBounds(size, c.x, c.y)) continue;
      const k = c.x + "," + c.y;
      if (seen[k]) continue;
      seen[k] = true;
      cells.push(c);
    }
    return cells;
  }

  function pickTentacleOrigin(board) {
    const size = board.length;
    const candidates = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cl = board[y][x];
        if (!cl.shot && cl.typ !== "island") candidates.push({ x: x, y: y });
      }
    }
    if (!candidates.length) return { x: Math.floor(size / 2), y: Math.floor(size / 2) };
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function livingKrakenHits(side) {
    let hp = 0;
    let max = 0;
    for (let i = 0; i < side.ships.length; i++) {
      const s = side.ships[i];
      if (s.kind !== "kraken") continue;
      max += s.len;
      for (let j = 0; j < s.cells.length; j++) {
        const c = s.cells[j];
        if (!side.board[c.y][c.x].shot) hp++;
      }
    }
    return { hp: hp, max: max || 1 };
  }

  global.Battle = {
    makeGrid: makeGrid,
    inBounds: inBounds,
    neighbors8: neighbors8,
    shipCells: shipCells,
    canPlace: canPlace,
    placeShip: placeShip,
    removeShip: removeShip,
    clearShips: clearShips,
    buildSide: buildSide,
    applyShot: applyShot,
    allSunk: allSunk,
    remainingShips: remainingShips,
    revealArea: revealArea,
    revealRandomShipCell: revealRandomShipCell,
    lineCells: lineCells,
    createAI: createAI,
    repairOneHit: repairOneHit,
    tentaclePattern: tentaclePattern,
    pickTentacleOrigin: pickTentacleOrigin,
    livingKrakenHits: livingKrakenHits,
    DIRS4: DIRS4
  };
})(window);
