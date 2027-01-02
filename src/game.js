import { isWord } from "./dictionary.js";

export const COLLAPSE_AT = 5;
export const SEAMS_COLLAPSE_AT = 7;
export const RACK_SIZE = 7;
export const START_SPAN = 3;

export function collapseAtFor(mode) {
  return mode === "seams" ? SEAMS_COLLAPSE_AT : COLLAPSE_AT;
}

export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8,
  K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1,
  U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

const BAG_COUNTS = {
  A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1,
  K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6,
  U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1,
};

export function minLengthFor(mode) {
  return mode === "easy" ? 2 : 3;
}

export function growsWithWordGaps(mode) {
  return mode === "seams";
}

export function growBoard(board, mode) {
  const grown = [...board];
  if (growsWithWordGaps(mode)) {
    const runs = wordRuns(board, minLengthFor(mode));
    for (let i = runs.length - 1; i > 0; i -= 1) {
      if (runs[i].start === runs[i - 1].end + 1) {
        grown.splice(runs[i].start, 0, null);
      }
    }
  }
  return [null, ...grown, null];
}

export function createBag(rng = Math.random) {
  const bag = [];
  for (const [letter, count] of Object.entries(BAG_COUNTS)) {
    for (let i = 0; i < count; i += 1) bag.push(letter);
  }
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export function emptyCount(board) {
  return board.filter((slot) => slot == null).length;
}

export function placedThisRound(board) {
  return board
    .map((slot, slotIndex) => (slot?.fresh ? { ...slot, slotIndex } : null))
    .filter(Boolean);
}

export function letterRuns(board) {
  const runs = [];
  let current = null;
  board.forEach((slot, index) => {
    if (slot) {
      if (!current) current = { start: index, end: index, text: slot.letter };
      else {
        current.end = index;
        current.text += slot.letter;
      }
    } else if (current) {
      runs.push(current);
      current = null;
    }
  });
  if (current) runs.push(current);
  return runs;
}

function runKey(slot) {
  if (slot.group != null) return `g:${slot.group}`;
  return "loose";
}

export function wordRuns(board, minLen = 1) {
  const runs = [];
  let current = null;
  board.forEach((slot, index) => {
    if (!slot) {
      if (current) runs.push(current);
      current = null;
      return;
    }
    const key = runKey(slot);
    if (!current || current.key !== key) {
      if (current) runs.push(current);
      current = { start: index, end: index, text: slot.letter, key };
    } else {
      current.end = index;
      current.text += slot.letter;
    }
  });
  if (current) runs.push(current);
  return runs.flatMap((run) => {
    if (run.key !== "loose" || run.text.length >= minLen) return [run];
    return board.slice(run.start, run.end + 1).map((slot, offset) => ({
      start: run.start + offset,
      end: run.start + offset,
      text: slot.letter,
      key: "loose",
    }));
  });
}

function unweldSpan(board, slotIndex, minLen = 1) {
  const runs = wordRuns(board, minLen);
  const selectedIndex = runs.findIndex((run) => slotIndex >= run.start && slotIndex <= run.end);
  if (selectedIndex < 0) return null;
  let startIndex = selectedIndex;
  let endIndex = selectedIndex;
  while (startIndex > 0 && runs[startIndex - 1].key === "loose" && runs[startIndex - 1].end === runs[startIndex].start - 1) {
    startIndex -= 1;
  }
  while (endIndex < runs.length - 1 && runs[endIndex + 1].key === "loose" && runs[endIndex + 1].start === runs[endIndex].end + 1) {
    endIndex += 1;
  }
  const start = runs[startIndex].start;
  const end = runs[endIndex].end;
  return {
    start,
    end,
    text: board.slice(start, end + 1).map((slot) => slot.letter).join(""),
  };
}

export function lockedGroups(board) {
  const groups = [];
  let current = null;
  board.forEach((slot, index) => {
    if (slot?.locked) {
      if (!current || current.group !== slot.group || current.end !== index - 1) {
        if (current) groups.push(current);
        current = { start: index, end: index, group: slot.group };
      } else {
        current.end = index;
      }
    } else if (current) {
      groups.push(current);
      current = null;
    }
  });
  if (current) groups.push(current);
  return groups;
}

export function wordScore(text) {
  const letters = text.toUpperCase();
  const face = [...letters].reduce((sum, letter) => sum + (LETTER_VALUES[letter] || 0), 0);
  return face + letters.length;
}

export function scoreBoard(board, minLen = 1) {
  return wordRuns(board, minLen).reduce((sum, run) => sum + wordScore(run.text), 0);
}

export function cloneState(state) {
  return {
    ...state,
    board: state.board.map((slot) => (slot ? { ...slot } : null)),
    rack: [...state.rack],
    bag: [...state.bag],
    selected: state.selected ? { ...state.selected } : null,
    pendingPeel: state.pendingPeel ? { ...state.pendingPeel } : null,
  };
}

function drawIntoRack(state) {
  while (state.rack.length < RACK_SIZE && state.bag.length > 0) {
    state.rack.push(state.bag.pop());
  }
}

function fail(state, error) {
  return { ok: false, state, error };
}

function succeed(state, message = "") {
  state.message = message;
  return { ok: true, state, error: "" };
}

function groupAt(board, slotIndex) {
  return lockedGroups(board).find((group) => slotIndex >= group.start && slotIndex <= group.end);
}

export function pendingPeelSlot(state) {
  if (!state.pendingPeel) return -1;
  return state.board.findIndex((slot) => slot?.id === state.pendingPeel.id);
}

function peelPrompt(state) {
  return `Weld ${state.pendingPeel.letter} onto a touching letter or word.`;
}

function blockIfPeeling(state) {
  if (!state.pendingPeel) return null;
  return fail(state, peelPrompt(state));
}

function isLegalWord(text, minLen, words) {
  return text.length >= minLen && isWord(words, text);
}

function lockRuns(state) {
  for (const run of wordRuns(state.board, state.minLen)) {
    const group = state.nextGroup;
    state.nextGroup += 1;
    for (let i = run.start; i <= run.end; i += 1) {
      state.board[i] = { ...state.board[i], locked: true, fresh: false, group };
    }
  }
}

export function createGame({ mode = "easy", rng = Math.random } = {}) {
  const minLen = minLengthFor(mode);
  const state = {
    mode,
    minLen,
    collapseAt: collapseAtFor(mode),
    board: Array.from({ length: START_SPAN }, () => null),
    rack: [],
    bag: createBag(rng),
    score: 0,
    round: 1,
    status: "playing",
    message: "Place letters, then end the round.",
    nextId: 1,
    nextGroup: 1,
    selected: null,
    pendingPeel: null,
  };
  drawIntoRack(state);
  return state;
}

export function validateBoard(state, words) {
  const runs = wordRuns(state.board, state.minLen);
  if (runs.length === 0) return "Place at least one word.";
  for (const run of runs) {
    if (run.text.length < state.minLen) {
      return `"${run.text}" is shorter than ${state.minLen} letters.`;
    }
    if (!isWord(words, run.text)) {
      return `"${run.text}" is not in the word list.`;
    }
  }
  if (emptyCount(state.board) >= state.collapseAt) {
    return `The span collapses at ${state.collapseAt} empty slots.`;
  }
  return "";
}

export function placeFromRack(state, rackIndex, slotIndex) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  if (rackIndex < 0 || rackIndex >= state.rack.length) return fail(state, "No letter selected.");
  if (slotIndex < 0 || slotIndex >= state.board.length) return fail(state, "That slot is off the span.");
  if (state.board[slotIndex]) return fail(state, "That slot is filled.");
  const next = cloneState(state);
  const letter = next.rack.splice(rackIndex, 1)[0];
  next.board[slotIndex] = { letter, locked: false, fresh: true, id: next.nextId, group: null };
  next.nextId += 1;
  next.selected = null;
  return succeed(next);
}

export function moveLoose(state, fromSlot, toSlot) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const peeling = blockIfPeeling(state);
  if (peeling) return peeling;
  const tile = state.board[fromSlot];
  if (!tile) return fail(state, "That slot is empty.");
  if (tile.locked) return fail(state, "Locked letters slide with their word.");
  if (toSlot < 0 || toSlot >= state.board.length) return fail(state, "That slot is off the span.");
  if (state.board[toSlot]) return fail(state, "That slot is filled.");
  const next = cloneState(state);
  next.board[toSlot] = next.board[fromSlot];
  next.board[fromSlot] = null;
  next.selected = null;
  return succeed(next);
}

export function returnToRack(state, slotIndex) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const peeling = blockIfPeeling(state);
  if (peeling) return peeling;
  const tile = state.board[slotIndex];
  if (!tile) return fail(state, "That slot is empty.");
  if (tile.locked) return fail(state, "Locked letters stay on the span.");
  const next = cloneState(state);
  next.rack.push(tile.letter);
  next.board[slotIndex] = null;
  next.selected = null;
  return succeed(next);
}

export function slideWord(state, slotIndex, direction) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const group = groupAt(state.board, slotIndex);
  if (state.pendingPeel) {
    const peelGroup = groupAt(state.board, pendingPeelSlot(state));
    if (!peelGroup || !group || group.group !== peelGroup.group) {
      return fail(state, peelPrompt(state));
    }
  }
  if (!group) return fail(state, "Select a locked word to slide.");
  const nextIndex = direction < 0 ? group.start - 1 : group.end + 1;
  if (nextIndex < 0 || nextIndex >= state.board.length || state.board[nextIndex]) {
    return fail(state, "That word cannot slide further.");
  }
  const next = cloneState(state);
  if (direction < 0) {
    for (let i = group.start; i <= group.end; i += 1) next.board[i - 1] = next.board[i];
    next.board[group.end] = null;
  } else {
    for (let i = group.end; i >= group.start; i -= 1) next.board[i + 1] = next.board[i];
    next.board[group.start] = null;
  }
  next.selected = { type: "slot", slotIndex: direction < 0 ? slotIndex - 1 : slotIndex + 1 };
  return succeed(next);
}

export function slideWordTo(state, slotIndex, targetIndex) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const group = groupAt(state.board, slotIndex);
  if (state.pendingPeel) {
    const peelGroup = groupAt(state.board, pendingPeelSlot(state));
    if (!peelGroup || !group || group.group !== peelGroup.group) {
      return fail(state, peelPrompt(state));
    }
  }
  if (!group) return fail(state, "Select a locked word to slide.");
  if (targetIndex < 0 || targetIndex >= state.board.length) return fail(state, "That slot is off the span.");
  if (targetIndex >= group.start && targetIndex <= group.end) return succeed(cloneState(state));
  if (state.board[targetIndex]) return fail(state, "That slot is filled.");

  const direction = targetIndex < group.start ? -1 : 1;
  const steps = direction < 0 ? group.start - targetIndex : targetIndex - group.end;
  if (state.pendingPeel && steps !== 1) {
    return fail(state, "A peeled letter can slide only into an adjacent gap.");
  }
  for (let step = 1; step <= steps; step += 1) {
    const check = direction < 0 ? group.start - step : group.end + step;
    if (state.board[check]) return fail(state, "That word cannot slide further.");
  }

  let next = state;
  let current = slotIndex;
  for (let step = 0; step < steps; step += 1) {
    const slid = slideWord(next, current, direction);
    if (!slid.ok) return slid;
    next = slid.state;
    current += direction;
  }
  return succeed(next);
}

function weldRange(state, start, end, words) {
  const text = state.board
    .slice(start, end + 1)
    .map((slot) => slot.letter)
    .join("");
  if (text.length < state.minLen || !isWord(words, text)) return null;
  const next = cloneState(state);
  const group = next.nextGroup;
  next.nextGroup += 1;
  for (let i = start; i <= end; i += 1) {
    next.board[i] = { ...next.board[i], locked: true, group };
  }
  next.pendingPeel = null;
  return succeed(next, `Welded ${text}.`);
}

function rangeHasPeel(state, start, end) {
  const peelIndex = pendingPeelSlot(state);
  return peelIndex < 0 || (peelIndex >= start && peelIndex <= end);
}

export function weldAt(state, slotIndex, words) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const runs = wordRuns(state.board, state.minLen);
  const selected = runs.find((run) => slotIndex >= run.start && slotIndex <= run.end);
  if (!selected) return fail(state, "Select letters to weld.");
  const right = runs.find((run) => run.start === selected.end + 1);
  const left = runs.find((run) => run.end === selected.start - 1);
  const neighbors = [right, left].filter(Boolean);
  if (neighbors.length === 0) return fail(state, "Weld needs touching letters or words.");

  let pairStart = selected.start;
  let pairEnd = selected.end;
  for (const neighbor of neighbors) {
    pairStart = Math.min(selected.start, neighbor.start);
    pairEnd = Math.max(selected.end, neighbor.end);
    const pair = rangeHasPeel(state, pairStart, pairEnd)
      ? weldRange(state, pairStart, pairEnd, words)
      : null;
    if (pair) return pair;
  }

  const selectedIndex = runs.findIndex((run) => run === selected);
  let best = null;
  for (let i = selectedIndex; i >= 0; i -= 1) {
    if (i < selectedIndex && runs[i].end + 1 !== runs[i + 1].start) break;
    for (let j = selectedIndex; j < runs.length; j += 1) {
      if (j > selectedIndex && runs[j - 1].end + 1 !== runs[j].start) break;
      if (i === j) continue;
      const start = runs[i].start;
      const end = runs[j].end;
      if (!rangeHasPeel(state, start, end)) continue;
      const text = state.board.slice(start, end + 1).map((slot) => slot.letter).join("");
      if (text.length < state.minLen || !isWord(words, text)) continue;
      if (!best || end - start < best.end - best.start) best = { start, end };
    }
  }
  if (best) return weldRange(state, best.start, best.end, words);

  if (state.pendingPeel) return fail(state, peelPrompt(state));

  const pairText = state.board.slice(pairStart, pairEnd + 1).map((slot) => slot.letter).join("");
  return fail(state, `"${pairText}" cannot be welded.`);
}

export function unweldAt(state, slotIndex, words) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const peeling = blockIfPeeling(state);
  if (peeling) return peeling;
  const span = unweldSpan(state.board, slotIndex, state.minLen);
  if (!span) return fail(state, "Select a letter inside a word to unweld.");
  if (slotIndex <= span.start || slotIndex > span.end) {
    return fail(state, "Choose a split inside the selected letters.");
  }
  const left = state.board.slice(span.start, slotIndex).map((slot) => slot.letter).join("");
  const right = state.board.slice(slotIndex, span.end + 1).map((slot) => slot.letter).join("");
  const twoWords = isLegalWord(left, state.minLen, words) && isLegalWord(right, state.minLen, words);
  const peelRight = right.length === 1 && isLegalWord(left, state.minLen, words);
  const peelLeft = left.length === 1 && isLegalWord(right, state.minLen, words);
  if (!twoWords && !peelRight && !peelLeft) {
    if (left.length < state.minLen || right.length < state.minLen) {
      return fail(state, `"${left}" + "${right}" is too short to unweld.`);
    }
    return fail(state, `"${left}" + "${right}" is not a legal unweld.`);
  }
  const next = cloneState(state);
  const used = next.board.reduce((max, slot) => Math.max(max, slot?.group || 0), next.nextGroup - 1);
  const leftGroup = used + 1;
  const rightGroup = used + 2;
  next.nextGroup = rightGroup + 1;
  for (let i = span.start; i < slotIndex; i += 1) {
    next.board[i] = { ...next.board[i], locked: true, group: leftGroup };
  }
  for (let i = slotIndex; i <= span.end; i += 1) {
    next.board[i] = { ...next.board[i], locked: true, group: rightGroup };
  }
  if (twoWords) return succeed(next, `Unwelded ${left} and ${right}.`);

  const peelIndex = peelRight ? slotIndex : span.start;
  next.pendingPeel = { id: next.board[peelIndex].id, letter: next.board[peelIndex].letter };
  next.selected = { type: "slot", slotIndex: peelIndex };
  return succeed(next, `Peeled ${next.pendingPeel.letter}. Weld it onto a touching letter or word.`);
}

function gapLeft(board, index) {
  for (let i = index - 1; i >= 0; i -= 1) if (!board[i]) return i;
  return -1;
}

function gapRight(board, index) {
  for (let i = index + 1; i < board.length; i += 1) if (!board[i]) return i;
  return -1;
}

function sameRun(board, leftIndex, rightIndex) {
  if (leftIndex < 0 || rightIndex >= board.length) return false;
  const left = board[leftIndex];
  const right = board[rightIndex];
  return Boolean(left && right && runKey(left) === runKey(right));
}

function splitsWord(board, index) {
  return index > 0 && index < board.length && Boolean(board[index]) && sameRun(board, index - 1, index);
}

function openSlotBefore(board, index) {
  if (index < 0 || index > board.length) return null;
  const next = board.map((slot) => (slot ? { ...slot } : null));
  if (index < next.length && !next[index]) return { board: next, placeAt: index };
  if (index < next.length && splitsWord(next, index)) return { split: true };

  const left = gapLeft(next, index);
  const right = index < next.length ? gapRight(next, index) : -1;
  if (left < 0 && right < 0) return null;
  const useLeft = left >= 0 && (right < 0 || index - left <= right - index);
  if (useLeft) {
    for (let i = left; i < index - 1; i += 1) next[i] = next[i + 1];
    next[index - 1] = null;
    return { board: next, placeAt: index - 1 };
  }
  for (let i = right; i > index; i -= 1) next[i] = next[i - 1];
  next[index] = null;
  return { board: next, placeAt: index };
}

export function insertFromRack(state, rackIndex, beforeIndex) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  if (rackIndex < 0 || rackIndex >= state.rack.length) return fail(state, "No letter selected.");
  const opened = openSlotBefore(state.board, beforeIndex);
  if (opened?.split) return fail(state, "That would split a word.");
  if (!opened) return fail(state, "No gap can shift aside for that letter.");
  const next = cloneState(state);
  next.board = opened.board;
  const letter = next.rack.splice(rackIndex, 1)[0];
  next.board[opened.placeAt] = { letter, locked: false, fresh: true, id: next.nextId, group: null };
  next.nextId += 1;
  next.selected = { type: "slot", slotIndex: opened.placeAt };
  return succeed(next, `Placed ${letter}.`);
}

export function endRound(state, words) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const peeling = blockIfPeeling(state);
  if (peeling) return peeling;
  const error = validateBoard(state, words);
  if (error) {
    const next = cloneState(state);
    if (emptyCount(state.board) >= state.collapseAt) {
      next.status = "collapsed";
      next.message = error;
    }
    return fail(next, error);
  }

  const next = cloneState(state);
  const gained = scoreBoard(next.board, next.minLen);
  next.score += gained;
  lockRuns(next);
  const before = next.board.length;
  next.board = growBoard(next.board, next.mode);
  const grew = next.board.length - before;
  next.selected = null;
  if (emptyCount(next.board) >= next.collapseAt) {
    next.status = "collapsed";
    next.message = `Round scored ${gained}. The span grew by ${grew} and collapsed at ${next.collapseAt} empty slots.`;
    return fail(next, next.message);
  }
  next.round += 1;
  drawIntoRack(next);
  next.message = `Round scored ${gained}. The span grew by ${grew}.`;
  return succeed(next, next.message);
}

export function selectRack(state, rackIndex) {
  const next = cloneState(state);
  if (state.selected?.type === "rack" && state.selected.rackIndex === rackIndex) {
    next.selected = null;
    return next;
  }
  next.selected = { type: "rack", rackIndex };
  return next;
}

export function selectSlot(state, slotIndex) {
  const next = cloneState(state);
  next.selected = { type: "slot", slotIndex };
  return next;
}
