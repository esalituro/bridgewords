import { isWord } from "./dictionary.js";
import { wordRuns } from "./game.js";

function tileHtml(slot, index, selected, letterValues) {
  const selectedSlot = selected?.type === "slot" && selected.slotIndex === index;
  return `<button class="tile ${slot.locked ? "locked" : "loose"} ${selectedSlot ? "selected" : ""}" data-slot="${index}">${slot.letter}<small>${letterValues[slot.letter] || 0}</small></button>`;
}

function slotHtml(index, selected) {
  const selectedSlot = selected?.type === "slot" && selected.slotIndex === index;
  return `<button class="slot ${selectedSlot ? "selected" : ""}" data-slot="${index}" aria-label="Empty slot ${index + 1}"></button>`;
}

export function bridgeHtml(board, selected, letterValues, minLen = 2, words = null) {
  const runs = wordRuns(board);
  const runAt = new Map(runs.map((run) => [run.start, run]));
  const parts = [];

  for (let index = 0; index < board.length; index += 1) {
    const slot = board[index];
    if (!slot) {
      parts.push(slotHtml(index, selected));
      continue;
    }

    const run = runAt.get(index);
    if (!run) continue;

    const tiles = [];
    for (let i = run.start; i <= run.end; i += 1) {
      tiles.push(tileHtml(board[i], i, selected, letterValues));
    }
    const orphan = run.text.length < minLen;
    const unknown = !orphan && words && !isWord(words, run.text);
    const kind = orphan ? "orphan" : unknown ? "unknown" : "";
    const label = orphan ? `${run.text} · too short` : unknown ? `${run.text} · not a word` : run.text;
    const aria = orphan
      ? `Orphan ${run.text}, too short`
      : unknown
        ? `Unfinished ${run.text}, not a word`
        : `Word ${run.text}`;
    parts.push(`
      <div class="word ${kind}" data-word="${run.text}" aria-label="${aria}">
        <div class="word-tiles">${tiles.join("")}</div>
        <div class="word-label">${label}</div>
      </div>
    `);
    index = run.end;
  }

  return parts.join("");
}
