import { isWord } from "./dictionary.js";

export const COLLAPSE_AT = 5;
export const RACK_SIZE = 7;
export const START_SPAN = 3;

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
  return mode === "hard" ? 3 : 2;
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

export function wordRuns(board) {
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
  return runs;
}

function unweldSpan(board, slotIndex) {
  const runs = wordRuns(board);
  const selected = runs.find((run) => slotIndex >= run.start && slotIndex <= run.end);
  if (!selected) return null;
  let start = selected.start;
  let end = selected.end;
  const left = runs.find((run) => run.end === start - 1);
  const right = runs.find((run) => run.start === end + 1);
  if (left?.key === "loose") start = left.start;
  if (right?.key === "loose") end = right.end;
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

export function scoreBoard(board) {
  return wordRuns(board).reduce((sum, run) => sum + wordScore(run.text), 0);
}

function cloneState(state) {
  return {
    ...state,
    board: state.board.map((slot) => (slot ? { ...slot } : null)),
    rack: [...state.rack],
    bag: [...state.bag],
    selected: state.selected ? { ...state.selected } : null,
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

function lockRuns(state) {
  for (const run of wordRuns(state.board)) {
    const group = state.nextGroup;
    state.nextGroup += 1;
    for (let i = run.start; i <= run.end; i += 1) {
      state.board[i] = { ...state.board[i], locked: true, group };
    }
  }
}

export function createGame({ mode = "easy", rng = Math.random } = {}) {
  const minLen = minLengthFor(mode);
  const state = {
    mode,
    minLen,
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
  };
  drawIntoRack(state);
  return state;
}

export function validateBoard(state, words) {
  const runs = wordRuns(state.board);
  if (runs.length === 0) return "Place at least one word.";
  for (const run of runs) {
    if (run.text.length < state.minLen) {
      return `"${run.text}" is shorter than ${state.minLen} letters.`;
    }
    if (!isWord(words, run.text)) {
      return `"${run.text}" is not in the word list.`;
    }
  }
  if (emptyCount(state.board) >= COLLAPSE_AT) {
    return `The bridge collapses at ${COLLAPSE_AT} empty slots.`;
  }
  return "";
}

export function placeFromRack(state, rackIndex, slotIndex) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  if (rackIndex < 0 || rackIndex >= state.rack.length) return fail(state, "No letter selected.");
  if (slotIndex < 0 || slotIndex >= state.board.length) return fail(state, "That slot is off the bridge.");
  if (state.board[slotIndex]) return fail(state, "That slot is filled.");
  const next = cloneState(state);
  const letter = next.rack.splice(rackIndex, 1)[0];
  next.board[slotIndex] = { letter, locked: false, id: next.nextId, group: null };
  next.nextId += 1;
  next.selected = null;
  return succeed(next);
}

export function moveLoose(state, fromSlot, toSlot) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const tile = state.board[fromSlot];
  if (!tile) return fail(state, "That slot is empty.");
  if (tile.locked) return fail(state, "Locked letters slide with their word.");
  if (toSlot < 0 || toSlot >= state.board.length) return fail(state, "That slot is off the bridge.");
  if (state.board[toSlot]) return fail(state, "That slot is filled.");
  const next = cloneState(state);
  next.board[toSlot] = next.board[fromSlot];
  next.board[fromSlot] = null;
  next.selected = null;
  return succeed(next);
}

export function returnToRack(state, slotIndex) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const tile = state.board[slotIndex];
  if (!tile) return fail(state, "That slot is empty.");
  if (tile.locked) return fail(state, "Locked letters stay on the bridge.");
  const next = cloneState(state);
  next.rack.push(tile.letter);
  next.board[slotIndex] = null;
  next.selected = null;
  return succeed(next);
}

export function slideWord(state, slotIndex, direction) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const group = groupAt(state.board, slotIndex);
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

export function weldAt(state, slotIndex, words) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const runs = wordRuns(state.board);
  const left = runs.find((run) => slotIndex >= run.start && slotIndex <= run.end);
  if (!left) return fail(state, "Select letters to weld.");
  const right = runs.find((run) => run.start === left.end + 1)
    || runs.find((run) => run.end === left.start - 1);
  if (!right) return fail(state, "Weld needs touching letters or words.");
  const start = Math.min(left.start, right.start);
  const end = Math.max(left.end, right.end);
  const text = state.board
    .slice(start, end + 1)
    .map((slot) => slot.letter)
    .join("");
  if (text.length < state.minLen || !isWord(words, text)) {
    return fail(state, `"${text}" cannot be welded.`);
  }
  const next = cloneState(state);
  const group = next.nextGroup;
  next.nextGroup += 1;
  for (let i = start; i <= end; i += 1) {
    next.board[i] = { ...next.board[i], locked: true, group };
  }
  return succeed(next, `Welded ${text}.`);
}

export function unweldAt(state, slotIndex, words) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const span = unweldSpan(state.board, slotIndex);
  if (!span) return fail(state, "Select a letter inside a word to unweld.");
  if (slotIndex <= span.start || slotIndex > span.end) {
    return fail(state, "Choose a split inside the selected letters.");
  }
  const left = state.board.slice(span.start, slotIndex).map((slot) => slot.letter).join("");
  const right = state.board.slice(slotIndex, span.end + 1).map((slot) => slot.letter).join("");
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
  return succeed(next, `Unwelded ${left} and ${right}.`);
}

export function endRound(state, words) {
  if (state.status !== "playing") return fail(state, "The game is over.");
  const error = validateBoard(state, words);
  if (error) {
    const next = cloneState(state);
    if (emptyCount(state.board) >= COLLAPSE_AT) {
      next.status = "collapsed";
      next.message = error;
    }
    return fail(next, error);
  }

  const next = cloneState(state);
  const gained = scoreBoard(next.board);
  next.score += gained;
  lockRuns(next);
  next.board = [null, ...next.board, null];
  next.round += 1;
  drawIntoRack(next);
  next.selected = null;
  next.message = `Round scored ${gained}. The bridge grew by 2.`;
  return succeed(next, next.message);
}

export function selectRack(state, rackIndex) {
  const next = cloneState(state);
  next.selected = { type: "rack", rackIndex };
  return next;
}

export function selectSlot(state, slotIndex) {
  const next = cloneState(state);
  next.selected = { type: "slot", slotIndex };
  return next;
}
