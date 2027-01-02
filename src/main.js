import { bridgeFitScale } from "./bridgeFit.js";
import { bridgeHtml } from "./bridgeView.js";
import { parseWordList } from "./dictionary.js";
import {
  collapseAtFor,
  createGame,
  emptyCount,
  endRound,
  insertFromRack,
  LETTER_VALUES,
  moveLoose,
  placeFromRack,
  returnToRack,
  selectRack,
  selectSlot,
  slideWordTo,
  unweldAt,
  weldAt,
} from "./game.js";
import { describeMotion, emptyMotion } from "./motion.js";
import { recordRoundMove, undoRoundMove } from "./undo.js";

const app = document.querySelector("#app");

let words = new Set();
let game = null;
let mode = "easy";
let undoStack = [];
let motion = emptyMotion();
let drag = null;
let nativeDrag = false;
let suppressClick = false;

function render() {
  if (!game) {
    app.innerHTML = `<p>Loading dictionary…</p>`;
    return;
  }

  const empties = emptyCount(game.board);
  const collapseAt = game.collapseAt ?? collapseAtFor(game.mode);
  const sagLevel = Math.min(4, Math.ceil((empties / Math.max(1, collapseAt - 1)) * 4));
  const sagClass = `sag-${sagLevel}`;
  const selected = game.selected;
  const currentMotion = motion;
  motion = emptyMotion();
  const scoreShown = currentMotion.scoreTo > currentMotion.scoreFrom ? currentMotion.scoreFrom : game.score;
  const collapseClass = game.status === "collapsed" ? "is-collapsed" : "";
  const fallingClass = currentMotion.collapse ? "falling" : "";
  const grewClass = currentMotion.grew ? "just-grew" : "";

  app.innerHTML = `
    <h1>WordSpan</h1>
    <p class="lede">Fill the growing span, slide words through gaps, and stay under ${collapseAt} empty slots. ${mode === "seams" ? "Each round adds one empty slot at each end and opens a gap where two words are touching." : "Each round adds one empty slot at each end."}</p>
    <div class="toolbar">
      <label>Mode
        <select id="mode">
          <option value="easy" ${mode === "easy" ? "selected" : ""}>Easy · 2 letters</option>
          <option value="hard" ${mode === "hard" ? "selected" : ""}>Harder · 3 letters</option>
          <option value="seams" ${mode === "seams" ? "selected" : ""}>Seams · 3 letters</option>
        </select>
      </label>
      <button class="action" id="new-game">New game</button>
    </div>
    <section class="panel">
      <div class="stats">
        <span>Round ${game.round}</span>
        <span id="score">Score ${scoreShown}</span>
        <span>Bag ${game.bag.length}</span>
        <span>Empty ${empties} / ${collapseAt}</span>
      </div>
      <div class="meter"><div style="width:${Math.min(100, (empties / collapseAt) * 100)}%"></div></div>
      <div class="bridge-wrap ${sagClass}">
        <div class="bridge-scale ${collapseClass} ${fallingClass}">
          <div class="bridge ${sagClass} ${collapseClass} ${fallingClass} ${grewClass}" id="bridge">
            ${bridgeHtml(game.board, selected, LETTER_VALUES, game.minLen, words, game.pendingPeel?.id ?? null, currentMotion)}
          </div>
        </div>
      </div>
      <p class="hint">Drag tiles into the channel, drag words through gaps, use a join to weld or split. Undo rewinds this round.</p>
    </section>
    <section class="panel">
      <div class="rack" id="rack">
        ${game.rack.map((letter, index) => {
          const selectedRack = selected?.type === "rack" && selected.rackIndex === index;
          return `<button class="tile ${selectedRack ? "selected" : ""}" data-rack="${index}" draggable="true">${letter}<small>${LETTER_VALUES[letter] || 0}</small></button>`;
        }).join("")}
      </div>
      <p class="pool-legend"><span class="swatch rack-swatch"></span> Still on the rack <span class="swatch fresh-swatch"></span> Added to the span this round</p>
      <div class="actions" style="margin-top:14px">
        <button class="action" id="undo" ${undoStack.length === 0 ? "disabled" : ""}>Undo</button>
        <button class="action primary" id="end-round">End round</button>
      </div>
      <p class="message ${game.status === "collapsed" ? "game-over" : ""}">${game.message}</p>
    </section>
  `;

  fitBridge();
  clearGhosts();
  if (currentMotion.scoreTo > currentMotion.scoreFrom) {
    tickScore(currentMotion.scoreFrom, currentMotion.scoreTo);
  }
}

function tickScore(from, to) {
  const score = document.querySelector("#score");
  if (!score) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    score.textContent = `Score ${to}`;
    return;
  }
  const started = performance.now();
  const duration = 480;
  const step = (now) => {
    const t = Math.min(1, (now - started) / duration);
    const eased = 1 - (1 - t) ** 3;
    score.textContent = `Score ${Math.round(from + (to - from) * eased)}`;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function fitBridge() {
  const wrap = document.querySelector(".bridge-wrap");
  const scaleBox = document.querySelector(".bridge-scale");
  const bridge = document.querySelector("#bridge");
  if (!wrap || !scaleBox || !bridge) return;

  bridge.style.transform = "none";
  scaleBox.style.width = "max-content";
  scaleBox.style.height = "auto";

  const needed = bridge.scrollWidth;
  const height = bridge.offsetHeight;
  const scale = bridgeFitScale(wrap.clientWidth, needed);
  scaleBox.style.width = `${needed * scale}px`;
  scaleBox.style.height = `${height * scale}px`;
  bridge.style.transform = `scale(${scale})`;
}

function apply(result) {
  undoStack = recordRoundMove(undoStack, game, result);
  motion = describeMotion(game, result.state);
  game = result.state;
  if (!result.ok) game.message = result.error;
  render();
}

function undo() {
  const restored = undoRoundMove(undoStack);
  if (!restored.state) return;
  undoStack = restored.stack;
  game = restored.state;
  render();
}

function resetGame() {
  undoStack = [];
  motion = emptyMotion();
  game = createGame({ mode });
}

function clearDropReady() {
  document.querySelectorAll(".drop-ready").forEach((node) => node.classList.remove("drop-ready"));
}

function targetsFromNode(node) {
  if (!node) return {};
  return {
    rack: node.closest("#rack"),
    slot: node.closest("[data-slot]"),
    split: node.closest("[data-split]"),
  };
}

function dropTarget(x, y) {
  const node = document.elementsFromPoint(x, y).find((el) => app.contains(el));
  return targetsFromNode(node);
}

function markDropReady(x, y) {
  clearDropReady();
  const target = dropTarget(x, y);
  if (target.split) target.split.classList.add("drop-ready");
  else if (target.slot) target.slot.classList.add("drop-ready");
  else if (target.rack) target.rack.classList.add("drop-ready");
}

function clearGhosts() {
  document.querySelectorAll(".drag-ghost").forEach((node) => node.remove());
}

function startGhost(label, x, y) {
  clearGhosts();
  const ghost = document.createElement("div");
  ghost.className = "tile drag-ghost";
  ghost.textContent = label;
  ghost.style.left = `${x}px`;
  ghost.style.top = `${y}px`;
  document.body.appendChild(ghost);
  return ghost;
}

function finishDrag(x, y, node = null) {
  if (!drag) return;
  nativeDrag = false;
  const current = drag;
  drag = null;
  current.ghost?.remove();
  clearGhosts();
  clearDropReady();
  if (!current.moved) return;

  suppressClick = true;
  setTimeout(() => {
    suppressClick = false;
  }, 0);
  const target = node ? targetsFromNode(node) : dropTarget(x, y);

  if (current.kind === "rack") {
    if (target.split) {
      apply(insertFromRack(game, current.rackIndex, Number(target.split.dataset.split)));
      return;
    }
    if (target.slot && !game.board[Number(target.slot.dataset.slot)]) {
      apply(placeFromRack(game, current.rackIndex, Number(target.slot.dataset.slot)));
      return;
    }
    render();
    return;
  }

  if (current.kind === "loose") {
    if (target.rack) {
      apply(returnToRack(game, current.slotIndex));
      return;
    }
    if (target.slot && !game.board[Number(target.slot.dataset.slot)]) {
      apply(moveLoose(game, current.slotIndex, Number(target.slot.dataset.slot)));
      return;
    }
    render();
    return;
  }

  if (current.kind === "word" && target.slot && !game.board[Number(target.slot.dataset.slot)]) {
    apply(slideWordTo(game, current.slotIndex, Number(target.slot.dataset.slot)));
    return;
  }
  render();
}

function beginDrag(kind, payload, label, x, y) {
  drag = {
    kind,
    ...payload,
    label,
    startX: x,
    startY: y,
    moved: false,
    ghost: null,
  };
}

function onDragStart(event) {
  if (!game) return;
  const rack = event.target.closest("[data-rack]");
  if (rack) {
    nativeDrag = true;
    beginDrag("rack", { rackIndex: Number(rack.dataset.rack) }, rack.childNodes[0].textContent, event.clientX, event.clientY);
    event.dataTransfer?.setData("text/plain", rack.childNodes[0].textContent);
    return;
  }
  const loose = event.target.closest("[data-loose]");
  if (loose) {
    nativeDrag = true;
    beginDrag("loose", { slotIndex: Number(loose.dataset.loose) }, loose.childNodes[0].textContent, event.clientX, event.clientY);
    event.dataTransfer?.setData("text/plain", loose.childNodes[0].textContent);
    return;
  }
  const locked = event.target.closest("[data-slot]");
  const word = event.target.closest(".word");
  if (word && locked && game.board[Number(locked.dataset.slot)]?.locked) {
    nativeDrag = true;
    beginDrag("word", { slotIndex: Number(locked.dataset.slot) }, word.dataset.word, event.clientX, event.clientY);
    event.dataTransfer?.setData("text/plain", word.dataset.word);
  }
}

function onDragOver(event) {
  if (!drag) return;
  event.preventDefault();
  drag.moved = true;
  markDropReady(event.clientX, event.clientY);
}

function onDrop(event) {
  if (!drag) return;
  event.preventDefault();
  drag.moved = true;
  finishDrag(event.clientX, event.clientY, event.target);
}

function onDragEnd() {
  if (!drag) {
    nativeDrag = false;
    clearGhosts();
    return;
  }
  drag.ghost?.remove();
  clearGhosts();
  clearDropReady();
  drag = null;
  nativeDrag = false;
}

function onPointerDown(event) {
  if (event.button !== 0 || !game) return;
  const join = event.target.closest(".join, .split");
  if (join) return;

  const rack = event.target.closest("[data-rack]");
  if (rack) {
    drag = {
      kind: "rack",
      rackIndex: Number(rack.dataset.rack),
      label: rack.childNodes[0].textContent,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      ghost: null,
    };
    return;
  }

  const loose = event.target.closest("[data-loose]");
  if (loose) {
    drag = {
      kind: "loose",
      slotIndex: Number(loose.dataset.loose),
      label: loose.childNodes[0].textContent,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      ghost: null,
    };
    return;
  }

  const word = event.target.closest(".word");
  const tile = event.target.closest("[data-slot]");
  if (word && tile && game.board[Number(tile.dataset.slot)]?.locked) {
    drag = {
      kind: "word",
      slotIndex: Number(tile.dataset.slot),
      label: word.dataset.word,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      ghost: null,
    };
  }
}

function onPointerMove(event) {
  if (!drag) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  if (!drag.ghost) drag.ghost = startGhost(drag.label, event.clientX, event.clientY);
  drag.ghost.style.left = `${event.clientX}px`;
  drag.ghost.style.top = `${event.clientY}px`;
  markDropReady(event.clientX, event.clientY);
}

function onPointerUp(event) {
  if (nativeDrag) return;
  finishDrag(event.clientX, event.clientY);
}

function onClick(event) {
  if (suppressClick) {
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (!game) return;

  if (event.target.closest("#new-game")) {
    resetGame();
    render();
    return;
  }
  if (event.target.closest("#undo")) {
    undo();
    return;
  }
  if (event.target.closest("#end-round")) {
    apply(endRound(game, words));
    return;
  }

  const rack = event.target.closest("[data-rack]");
  if (rack) {
    game = selectRack(game, Number(rack.dataset.rack));
    render();
    return;
  }

  const split = event.target.closest("[data-split]");
  if (split && game.selected?.type === "rack") {
    apply(insertFromRack(game, game.selected.rackIndex, Number(split.dataset.split)));
    return;
  }

  const weld = event.target.closest("[data-weld]");
  if (weld) {
    apply(weldAt(game, Number(weld.dataset.weld), words));
    return;
  }

  const unweld = event.target.closest("[data-unweld]");
  if (unweld) {
    apply(unweldAt(game, Number(unweld.dataset.unweld), words));
    return;
  }

  const slotButton = event.target.closest("[data-slot]");
  if (!slotButton) return;
  const slotIndex = Number(slotButton.dataset.slot);
  const selected = game.selected;

  if (selected?.type === "rack" && !game.board[slotIndex]) {
    apply(placeFromRack(game, selected.rackIndex, slotIndex));
    return;
  }
  if (selected?.type === "slot" && selected.slotIndex !== slotIndex && !game.board[slotIndex]) {
    const from = game.board[selected.slotIndex];
    if (from && !from.locked) {
      apply(moveLoose(game, selected.slotIndex, slotIndex));
      return;
    }
    if (from?.locked) {
      apply(slideWordTo(game, selected.slotIndex, slotIndex));
      return;
    }
  }
  game = selectSlot(game, slotIndex);
  render();
}

function onChange(event) {
  if (event.target.id !== "mode") return;
  mode = event.target.value;
  resetGame();
  render();
}

function onKeyDown(event) {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z" || event.shiftKey) return;
  event.preventDefault();
  undo();
}

async function boot() {
  const response = await fetch("/words.txt");
  words = parseWordList(await response.text());
  resetGame();
  window.addEventListener("resize", fitBridge);
  window.addEventListener("keydown", onKeyDown);
  app.addEventListener("click", onClick);
  app.addEventListener("change", onChange);
  app.addEventListener("pointerdown", onPointerDown);
  app.addEventListener("dragstart", onDragStart);
  app.addEventListener("dragover", onDragOver);
  app.addEventListener("drop", onDrop);
  app.addEventListener("dragend", onDragEnd);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  render();
}

boot();
