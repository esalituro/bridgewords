import { isWord } from "./dictionary.js";
import { wordRuns } from "./game.js";

function tileHtml(slot, index, selected, letterValues, peelId, motion, slideWithWord) {
  const selectedSlot = selected?.type === "slot" && selected.slotIndex === index;
  const classes = ["tile", slot.locked ? "locked" : "loose"];
  if (slot.fresh) classes.push("fresh");
  if (peelId != null && slot.id === peelId) classes.push("peel");
  if (selectedSlot) classes.push("selected");
  if (motion.dropped?.includes(slot.id)) classes.push("just-dropped");
  const slide = !slideWithWord && motion.slid?.[slot.id];
  if (slide) classes.push("just-slid");
  const drag = slot.locked ? ` draggable="true"` : ` data-loose="${index}" draggable="true"`;
  const style = slide ? ` style="--slide-x:${slide * 56}px"` : "";
  return `<button class="${classes.join(" ")}" data-slot="${index}"${drag}${style}>${slot.letter}<small>${letterValues[slot.letter] || 0}</small></button>`;
}

function slotHtml(index, selected) {
  const selectedSlot = selected?.type === "slot" && selected.slotIndex === index;
  return `<button class="slot ${selectedSlot ? "selected" : ""}" data-slot="${index}" aria-label="Empty channel ${index + 1}"></button>`;
}

function splitHtml(beforeIndex) {
  return `<button class="split" data-split="${beforeIndex}" aria-label="Split before channel ${beforeIndex + 1}"></button>`;
}

function weldJoinHtml(leftIndex, beforeIndex) {
  return `<button class="split join weld-join" data-split="${beforeIndex}" data-weld="${leftIndex}" aria-label="Weld or insert at channel ${leftIndex + 1}"></button>`;
}

function splitJoinHtml(slotIndex) {
  return `<button class="join split-join" data-unweld="${slotIndex}" aria-label="Split before channel ${slotIndex + 1}"></button>`;
}

function hasGap(board) {
  return board.some((slot) => slot == null);
}

export function bridgeHtml(board, selected, letterValues, minLen = 2, words = null, peelId = null, motion = {}) {
  const runs = wordRuns(board, minLen);
  const runAt = new Map(runs.map((run) => [run.start, run]));
  const parts = [];
  const gapOpen = hasGap(board);

  if (board[0] && gapOpen) parts.push(splitHtml(0));

  for (let index = 0; index < board.length; index += 1) {
    const slot = board[index];
    if (!slot) {
      parts.push(slotHtml(index, selected));
      continue;
    }

    const run = runAt.get(index);
    if (!run) continue;

    const runSlots = [];
    for (let i = run.start; i <= run.end; i += 1) runSlots.push(board[i]);
    const slides = runSlots.map((slot) => motion.slid?.[slot.id]).filter((delta) => delta);
    const slideWithWord = slides.length === runSlots.length && slides.every((delta) => delta === slides[0]);
    const welded = runSlots.some((slot) => motion.welded?.includes(slot.id));
    const tiles = [];
    for (let i = run.start; i <= run.end; i += 1) {
      tiles.push(tileHtml(board[i], i, selected, letterValues, peelId, motion, slideWithWord));
      if (i < run.end) tiles.push(splitJoinHtml(i + 1));
    }
    const orphan = run.text.length < minLen;
    const unknown = !orphan && words && !isWord(words, run.text);
    const kind = [
      orphan ? "orphan" : unknown ? "unknown" : "",
      slideWithWord ? "just-slid" : "",
      welded ? "just-welded" : "",
    ].filter(Boolean).join(" ");
    const label = orphan ? `${run.text} · too short` : unknown ? `${run.text} · not a word` : run.text;
    const aria = orphan
      ? `Orphan ${run.text}, too short`
      : unknown
        ? `Unfinished ${run.text}, not a word`
        : `Word ${run.text}`;
    const wordStyle = slideWithWord ? ` style="--slide-x:${slides[0] * 56}px"` : "";
    parts.push(`
      <div class="word ${kind}" data-word="${run.text}" data-run-start="${run.start}" draggable="true" aria-label="${aria}"${wordStyle}>
        <div class="word-tiles">${tiles.join("")}</div>
        <div class="word-label">${label}</div>
      </div>
    `);

    const next = board[run.end + 1];
    if (next) parts.push(weldJoinHtml(run.end, run.end + 1));
    index = run.end;
  }

  if (board[board.length - 1] && gapOpen) parts.push(splitHtml(board.length));

  return parts.join("");
}
