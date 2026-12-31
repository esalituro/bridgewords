import { bridgeFitScale } from "./bridgeFit.js";
import { bridgeHtml } from "./bridgeView.js";
import { parseWordList } from "./dictionary.js";
import {
  COLLAPSE_AT,
  createGame,
  emptyCount,
  endRound,
  LETTER_VALUES,
  moveLoose,
  placeFromRack,
  returnToRack,
  selectRack,
  selectSlot,
  slideWord,
  unweldAt,
  weldAt,
} from "./game.js";

const app = document.querySelector("#app");

let words = new Set();
let game = null;
let mode = "easy";

function render() {
  if (!game) {
    app.innerHTML = `<p>Loading dictionary…</p>`;
    return;
  }

  const empties = emptyCount(game.board);
  const sagClass = `sag-${Math.min(empties, 4)}`;
  const selected = game.selected;

  app.innerHTML = `
    <h1>BridgeWords</h1>
    <p class="lede">Fill the growing bridge, slide words through gaps, and stay under ${COLLAPSE_AT} empty slots.</p>
    <div class="toolbar">
      <label>Mode
        <select id="mode">
          <option value="easy" ${mode === "easy" ? "selected" : ""}>Easy · 2 letters</option>
          <option value="hard" ${mode === "hard" ? "selected" : ""}>Harder · 3 letters</option>
        </select>
      </label>
      <button class="action" id="new-game">New game</button>
    </div>
    <section class="panel">
      <div class="stats">
        <span>Round ${game.round}</span>
        <span>Score ${game.score}</span>
        <span>Bag ${game.bag.length}</span>
        <span>Empty ${empties} / ${COLLAPSE_AT}</span>
      </div>
      <div class="meter"><div style="width:${Math.min(100, (empties / COLLAPSE_AT) * 100)}%"></div></div>
      <div class="bridge-wrap">
        <div class="bridge-scale">
          <div class="bridge ${sagClass}" id="bridge">
            ${bridgeHtml(game.board, selected, LETTER_VALUES, game.minLen, words)}
          </div>
        </div>
      </div>
      <p class="hint">Click a rack letter, then an empty slot. Short leftovers are marked too short and need to be welded to touching letters. To unweld, click the first letter of the right-hand piece, then Unweld here. Unweld can leave a short leftover or an unfinished piece; fix those before ending the round.</p>
    </section>
    <section class="panel">
      <div class="rack" id="rack">
        ${game.rack.map((letter, index) => {
          const selectedRack = selected?.type === "rack" && selected.rackIndex === index;
          return `<button class="tile ${selectedRack ? "selected" : ""}" data-rack="${index}">${letter}<small>${LETTER_VALUES[letter] || 0}</small></button>`;
        }).join("")}
      </div>
      <div class="actions" style="margin-top:14px">
        <button class="action" id="slide-left">Slide left</button>
        <button class="action" id="slide-right">Slide right</button>
        <button class="action" id="weld">Weld</button>
        <button class="action" id="unweld">Unweld here</button>
        <button class="action" id="return">Return letter</button>
        <button class="action primary" id="end-round">End round</button>
      </div>
      <p class="message ${game.status === "collapsed" ? "game-over" : ""}">${game.message}</p>
    </section>
  `;

  bind();
  fitBridge();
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
  game = result.state;
  if (!result.ok) game.message = result.error;
  render();
}

function selectedSlot() {
  return game.selected?.type === "slot" ? game.selected.slotIndex : -1;
}

function bind() {
  document.querySelector("#mode").addEventListener("change", (event) => {
    mode = event.target.value;
    game = createGame({ mode });
    render();
  });
  document.querySelector("#new-game").addEventListener("click", () => {
    game = createGame({ mode });
    render();
  });

  document.querySelectorAll("[data-rack]").forEach((button) => {
    button.addEventListener("click", () => {
      game = selectRack(game, Number(button.dataset.rack));
      render();
    });
  });

  document.querySelectorAll("[data-slot]").forEach((button) => {
    button.addEventListener("click", () => {
      const slotIndex = Number(button.dataset.slot);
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
      }
      game = selectSlot(game, slotIndex);
      render();
    });
  });

  document.querySelector("#slide-left").addEventListener("click", () => {
    apply(slideWord(game, selectedSlot(), -1));
  });
  document.querySelector("#slide-right").addEventListener("click", () => {
    apply(slideWord(game, selectedSlot(), 1));
  });
  document.querySelector("#weld").addEventListener("click", () => {
    apply(weldAt(game, selectedSlot(), words));
  });
  document.querySelector("#unweld").addEventListener("click", () => {
    apply(unweldAt(game, selectedSlot(), words));
  });
  document.querySelector("#return").addEventListener("click", () => {
    apply(returnToRack(game, selectedSlot()));
  });
  document.querySelector("#end-round").addEventListener("click", () => {
    apply(endRound(game, words));
  });
}

async function boot() {
  const response = await fetch("/words.txt");
  words = parseWordList(await response.text());
  game = createGame({ mode });
  window.addEventListener("resize", fitBridge);
  render();
}

boot();
