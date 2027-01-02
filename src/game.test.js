import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseWordList } from "./dictionary.js";
import {
  COLLAPSE_AT,
  SEAMS_COLLAPSE_AT,
  collapseAtFor,
  createGame,
  emptyCount,
  endRound,
  growBoard,
  insertFromRack,
  letterRuns,
  lockedGroups,
  wordRuns,
  moveLoose,
  pendingPeelSlot,
  placeFromRack,
  placedThisRound,
  returnToRack,
  scoreBoard,
  selectRack,
  slideWord,
  slideWordTo,
  unweldAt,
  validateBoard,
  weldAt,
  wordScore,
} from "./game.js";

const words = parseWordList(readFileSync(new URL("../public/words.txt", import.meta.url), "utf8"));

function seededRng(seed = 1) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function fillRack(state, letters) {
  state.rack = letters.split("");
  return state;
}

function placeWord(state, start, text) {
  let next = state;
  [...text].forEach((letter, offset) => {
    const rackIndex = next.rack.indexOf(letter);
    const result = placeFromRack(next, rackIndex, start + offset);
    expect(result.ok).toBe(true);
    next = result.state;
  });
  return next;
}

describe("WordSpan engine", () => {
  it("starts with a 3-slot span and a rack of 7", () => {
    const easy = createGame({ mode: "easy", rng: seededRng() });
    const hard = createGame({ mode: "hard", rng: seededRng() });
    const seams = createGame({ mode: "seams", rng: seededRng() });
    expect(easy.board).toHaveLength(3);
    expect(hard.board).toHaveLength(3);
    expect(seams.board).toHaveLength(3);
    expect(easy.rack).toHaveLength(7);
    expect(easy.minLen).toBe(2);
    expect(hard.minLen).toBe(3);
    expect(seams.minLen).toBe(3);
    expect(easy.collapseAt).toBe(COLLAPSE_AT);
    expect(hard.collapseAt).toBe(COLLAPSE_AT);
    expect(seams.collapseAt).toBe(SEAMS_COLLAPSE_AT);
    expect(collapseAtFor("seams")).toBe(7);
  });

  it("scores a legal end-of-round span and grows from the edges", () => {
    let game = fillRack(createGame({ mode: "easy", rng: seededRng(2) }), "CATSXXX");
    game = placeWord(game, 0, "AT");
    const expected = scoreBoard([{ letter: "A" }, { letter: "T" }]);
    const result = endRound(game, words);
    expect(result.ok).toBe(true);
    expect(result.state.score).toBe(expected);
    expect(result.state.board).toHaveLength(5);
    expect(result.state.board[0]).toBeNull();
    expect(result.state.board[3]).toBeNull();
    expect(result.state.board[4]).toBeNull();
    expect(result.state.board[1].locked).toBe(true);
    expect(result.state.rack).toHaveLength(7);
  });

  it("grows seams mode by adding gaps between words and at the ends", () => {
    const board = [
      { letter: "I", locked: true, id: 1, group: 1 },
      { letter: "F", locked: true, id: 2, group: 1 },
      { letter: "R", locked: true, id: 3, group: 2 },
      { letter: "O", locked: true, id: 4, group: 2 },
      { letter: "A", locked: true, id: 5, group: 2 },
      { letter: "D", locked: true, id: 6, group: 2 },
    ];
    expect(growBoard(board, "easy").map((slot) => slot?.letter || "_").join("")).toBe("_IFROAD_");
    expect(growBoard(board, "seams").map((slot) => slot?.letter || "_").join("")).toBe("_IF_ROAD_");
    expect(growBoard([
      null,
      ...board,
    ], "seams").map((slot) => slot?.letter || "_").join("")).toBe("__IF_ROAD_");
  });

  it("does not widen seams gaps that are already open, and still grows the ends", () => {
    const board = [
      null,
      { letter: "I", locked: true, id: 1, group: 1 },
      { letter: "F", locked: true, id: 2, group: 1 },
      null,
      { letter: "R", locked: true, id: 3, group: 2 },
      { letter: "O", locked: true, id: 4, group: 2 },
      { letter: "A", locked: true, id: 5, group: 2 },
      { letter: "D", locked: true, id: 6, group: 2 },
      null,
    ];
    expect(growBoard(board, "seams").map((slot) => slot?.letter || "_").join("")).toBe("__IF_ROAD__");
  });

  it("grows a seams round from the ends even when those ends are already open", () => {
    const game = createGame({ mode: "seams", rng: seededRng(15) });
    game.board = [
      null,
      { letter: "C", locked: true, id: 1, group: 1 },
      { letter: "A", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 1 },
      null,
      { letter: "D", locked: true, id: 4, group: 2 },
      { letter: "O", locked: true, id: 5, group: 2 },
      { letter: "G", locked: true, id: 6, group: 2 },
      null,
    ];
    const result = endRound(game, words);
    expect(result.ok).toBe(true);
    expect(result.state.board.map((slot) => slot?.letter || "_").join("")).toBe("__CAT_DOG__");
    expect(result.state.message).toMatch(/grew by 2/);
  });

  it("collapses when growth pushes the empty count to the line", () => {
    const easy = createGame({ mode: "easy", rng: seededRng(17) });
    easy.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "T", locked: true, id: 2, group: 1 },
      null,
      null,
      null,
    ];
    expect(emptyCount(easy.board)).toBe(3);
    const easyCollapsed = endRound(easy, words);
    expect(easyCollapsed.ok).toBe(false);
    expect(easyCollapsed.state.status).toBe("collapsed");
    expect(emptyCount(easyCollapsed.state.board)).toBe(5);
    expect(easyCollapsed.state.score).toBeGreaterThan(0);

    const seams = createGame({ mode: "seams", rng: seededRng(18) });
    seams.board = [
      { letter: "C", locked: true, id: 1, group: 1 },
      { letter: "A", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 1 },
      null,
      null,
      null,
      null,
      null,
      null,
    ];
    expect(emptyCount(seams.board)).toBe(6);
    const seamsCollapsed = endRound(seams, words);
    expect(seamsCollapsed.ok).toBe(false);
    expect(seamsCollapsed.state.status).toBe("collapsed");
    expect(emptyCount(seamsCollapsed.state.board)).toBe(8);
  });

  it("rejects a 2-letter word in seams mode", () => {
    const game = createGame({ mode: "seams", rng: seededRng(16) });
    game.board = [
      { letter: "A", locked: false, id: 1, group: null },
      { letter: "T", locked: false, id: 2, group: null },
      null,
    ];
    expect(validateBoard(game, words)).toMatch(/shorter than 3/);
  });

  it("lets seams continue under the collapse line and falls when growth reaches 7", () => {
    const game = createGame({ mode: "seams", rng: seededRng(14) });
    game.board = [
      { letter: "C", locked: true, id: 1, group: 1 },
      { letter: "A", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 1 },
      null,
      null,
      null,
      null,
    ];
    expect(emptyCount(game.board)).toBe(4);
    const survived = endRound(game, words);
    expect(survived.ok).toBe(true);
    expect(emptyCount(survived.state.board)).toBe(6);

    const packed = createGame({ mode: "seams", rng: seededRng(14) });
    const letters = "CATDOGBEDSUNFORTHE";
    packed.board = [...letters].map((letter, index) => ({
      letter,
      locked: true,
      id: index + 1,
      group: Math.floor(index / 3) + 1,
    }));
    const collapsed = endRound(packed, words);
    expect(collapsed.ok).toBe(false);
    expect(collapsed.state.status).toBe("collapsed");
    expect(emptyCount(collapsed.state.board)).toBeGreaterThanOrEqual(SEAMS_COLLAPSE_AT);
  });

  it("rejects a short or unknown run", () => {
    let game = fillRack(createGame({ mode: "hard", rng: seededRng(3) }), "ATXXXXX");
    game.board = [
      { letter: "A", locked: false, id: 1, group: null },
      { letter: "T", locked: false, id: 2, group: null },
      null,
    ];
    game.rack = ["X", "X", "X", "X", "X"];
    expect(validateBoard(game, words)).toMatch(/shorter than 3/);
    game.board[2] = { letter: "Z", locked: false, id: 99, group: null };
    expect(validateBoard(game, words)).toMatch(/not in the word list/);
  });

  it("stitches a triad in harder mode and leaves a pair unstitched", () => {
    const pair = [
      { letter: "A", locked: false, id: 1, group: null },
      { letter: "T", locked: false, id: 2, group: null },
    ];
    const triad = [
      { letter: "C", locked: false, id: 1, group: null },
      { letter: "A", locked: false, id: 2, group: null },
      { letter: "T", locked: false, id: 3, group: null },
    ];
    expect(wordRuns(pair, 2).map((run) => run.text)).toEqual(["AT"]);
    expect(wordRuns(pair, 3).map((run) => run.text)).toEqual(["A", "T"]);
    expect(wordRuns(triad, 3).map((run) => run.text)).toEqual(["CAT"]);
  });

  it("refuses to weld a 2-letter pair in harder mode", () => {
    const game = createGame({ mode: "hard", rng: seededRng(37) });
    game.board = [
      { letter: "A", locked: false, fresh: true, id: 1, group: null },
      { letter: "T", locked: false, fresh: true, id: 2, group: null },
      null,
    ];
    const welded = weldAt(game, 0, words);
    expect(welded.ok).toBe(false);
    expect(wordRuns(game.board, game.minLen).map((run) => run.text)).toEqual(["A", "T"]);
  });

  it("lets three loose letters stand as a triad in harder mode", () => {
    const game = createGame({ mode: "hard", rng: seededRng(38) });
    game.board = [
      { letter: "C", locked: false, fresh: true, id: 1, group: null },
      { letter: "A", locked: false, fresh: true, id: 2, group: null },
      { letter: "T", locked: false, fresh: true, id: 3, group: null },
      null,
      null,
    ];
    expect(wordRuns(game.board, game.minLen).map((run) => run.text)).toEqual(["CAT"]);
    expect(validateBoard(game, words)).toBe("");
  });

  it("lets a locked word slide through a gap", () => {
    let game = fillRack(createGame({ mode: "easy", rng: seededRng(4) }), "ATXXXXX");
    game = placeWord(game, 0, "AT");
    game = endRound(game, words).state;
    const slid = slideWord(game, 1, -1);
    expect(slid.ok).toBe(true);
    expect(letterRuns(slid.state.board)[0].text).toBe("AT");
    expect(slid.state.board[0].letter).toBe("A");
    expect(slid.state.board[3]).toBeNull();
  });

  it("returns only this round's letters to the rack", () => {
    let game = fillRack(createGame({ mode: "easy", rng: seededRng(5) }), "ATXXXXX");
    game = placeWord(game, 0, "A");
    const returned = returnToRack(game, 0);
    expect(returned.ok).toBe(true);
    expect(returned.state.rack).toContain("A");

    game = fillRack(createGame({ mode: "easy", rng: seededRng(6) }), "ATXXXXX");
    game = endRound(placeWord(game, 0, "AT"), words).state;
    expect(returnToRack(game, 1).ok).toBe(false);
  });

  it("collapses when a round ends with too many gaps", () => {
    const game = createGame({ mode: "easy", rng: seededRng(7) });
    game.board = Array.from({ length: COLLAPSE_AT + 2 }, () => null);
    game.board[0] = { letter: "A", locked: true, id: 1, group: 1 };
    game.board[1] = { letter: "T", locked: true, id: 2, group: 1 };
    expect(emptyCount(game.board)).toBeGreaterThanOrEqual(COLLAPSE_AT);
    const result = endRound(game, words);
    expect(result.ok).toBe(false);
    expect(result.state.status).toBe("collapsed");
  });

  it("welds and unwelds legal neighboring words", () => {
    const game = createGame({ mode: "easy", rng: seededRng(8) });
    game.board = [
      { letter: "I", locked: true, id: 1, group: 1 },
      { letter: "N", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 2 },
      { letter: "O", locked: true, id: 4, group: 2 },
    ];
    expect(lockedGroups(game.board)).toHaveLength(2);
    const welded = weldAt(game, 0, words);
    expect(welded.ok).toBe(true);
    expect(lockedGroups(welded.state.board)).toHaveLength(1);
    const split = unweldAt(welded.state, 2, words);
    expect(split.ok).toBe(true);
    expect(lockedGroups(split.state.board)).toHaveLength(2);
  });

  it("welds a too-short orphan onto touching letters", () => {
    const game = createGame({ mode: "easy", rng: seededRng(11) });
    game.board = [
      { letter: "A", locked: false, id: 1, group: null },
      { letter: "T", locked: true, id: 2, group: 1 },
      null,
    ];
    const welded = weldAt(game, 0, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["AT"]);
    expect(welded.state.board[0].locked).toBe(true);
  });

  it("rejects an unweld that would not leave two legal words", () => {
    const game = createGame({ mode: "easy", rng: seededRng(12) });
    game.board = [
      { letter: "M", locked: true, id: 1, group: 1 },
      { letter: "A", locked: true, id: 2, group: 1 },
      { letter: "W", locked: true, id: 3, group: 1 },
      { letter: "E", locked: false, id: 4, group: null },
      { letter: "H", locked: true, id: 5, group: 2 },
      { letter: "O", locked: true, id: 6, group: 2 },
      { letter: "T", locked: true, id: 7, group: 2 },
      { letter: "S", locked: true, id: 8, group: 2 },
    ];
    const split = unweldAt(game, 5, words);
    expect(split.ok).toBe(false);
    expect(split.error).toMatch(/not a legal unweld|too short/);
  });

  it("welds a single letter onto a touching word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(15) });
    game.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "T", locked: true, id: 2, group: 1 },
      { letter: "E", locked: false, id: 3, group: null },
    ];
    const welded = weldAt(game, 2, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["ATE"]);
  });

  it("welds a touching span into one word when the pairs are not words", () => {
    const game = createGame({ mode: "easy", rng: seededRng(16) });
    game.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "L", locked: true, id: 2, group: 1 },
      { letter: "I", locked: true, id: 3, group: 1 },
      { letter: "G", locked: true, id: 4, group: 2 },
      { letter: "N", locked: true, id: 5, group: 3 },
    ];
    expect(wordRuns(game.board).map((run) => run.text)).toEqual(["ALI", "G", "N"]);
    const pair = weldAt(game, 3, words);
    expect(pair.ok).toBe(true);
    expect(wordRuns(pair.state.board).map((run) => run.text)).toEqual(["ALIGN"]);
  });

  it("welds two new letters onto the same word without swallowing the packed span", () => {
    const game = createGame({ mode: "easy", rng: seededRng(36) });
    game.board = [
      { letter: "C", locked: true, id: 1, group: 1 },
      { letter: "R", locked: true, id: 2, group: 1 },
      { letter: "A", locked: true, id: 3, group: 1 },
      { letter: "S", locked: true, id: 4, group: 1 },
      { letter: "H", locked: true, id: 5, group: 1 },
      { letter: "E", locked: true, id: 6, group: 1 },
      { letter: "R", locked: true, id: 7, group: 1 },
      { letter: "L", locked: false, fresh: true, id: 8, group: null },
      { letter: "I", locked: true, id: 9, group: 2 },
      { letter: "F", locked: true, id: 10, group: 2 },
      { letter: "E", locked: false, fresh: true, id: 11, group: null },
      { letter: "N", locked: true, id: 12, group: 3 },
      { letter: "O", locked: true, id: 13, group: 3 },
      { letter: "R", locked: true, id: 14, group: 3 },
      { letter: "I", locked: true, id: 15, group: 3 },
    ];
    expect(wordRuns(game.board).map((run) => run.text)).toEqual(["CRASHER", "L", "IF", "E", "NORI"]);
    game.nextGroup = 4;
    const welded = weldAt(game, 7, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["CRASHER", "LIFE", "NORI"]);
    const fromRight = weldAt(game, 9, words);
    expect(fromRight.ok).toBe(true);
    expect(wordRuns(fromRight.state.board).map((run) => run.text)).toEqual(["CRASHER", "LIFE", "NORI"]);
  });

  it("refuses to unweld HOTS into leftovers", () => {
    const game = createGame({ mode: "easy", rng: seededRng(13) });
    game.board = [
      { letter: "H", locked: true, id: 1, group: 1 },
      { letter: "O", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 1 },
      { letter: "S", locked: true, id: 4, group: 1 },
    ];
    const split = unweldAt(game, 1, words);
    expect(split.ok).toBe(false);
  });

  it("unwelds newly placed letters with an older word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(10) });
    game.board = [
      { letter: "R", locked: false, id: 1, group: null },
      { letter: "O", locked: false, id: 2, group: null },
      { letter: "E", locked: false, id: 3, group: null },
      { letter: "S", locked: true, id: 4, group: 1 },
      { letter: "L", locked: true, id: 5, group: 1 },
      { letter: "I", locked: true, id: 6, group: 1 },
      { letter: "P", locked: true, id: 7, group: 1 },
    ];
    expect(wordRuns(game.board).map((run) => run.text)).toEqual(["ROE", "SLIP"]);
    const split = unweldAt(game, 4, words);
    expect(split.ok).toBe(true);
    expect(wordRuns(split.state.board).map((run) => run.text)).toEqual(["ROES", "LIP"]);
    const ended = endRound(split.state, words);
    expect(ended.ok).toBe(true);
    expect(ended.state.score).toBe(wordScore("ROES") + wordScore("LIP"));
  });

  it("marks letters placed this round and clears them after the round ends", () => {
    let game = fillRack(createGame({ mode: "easy", rng: seededRng(17) }), "ATXXXXX");
    game = placeFromRack(game, 0, 0).state;
    game = placeFromRack(game, 0, 1).state;
    expect(placedThisRound(game.board).map((slot) => slot.letter)).toEqual(["A", "T"]);
    const ended = endRound(game, words);
    expect(ended.ok).toBe(true);
    expect(placedThisRound(ended.state.board)).toEqual([]);
  });

  it("moves a loose letter into a gap", () => {
    let game = fillRack(createGame({ mode: "easy", rng: seededRng(9) }), "ATXXXXX");
    game = placeFromRack(game, 0, 0).state;
    const moved = moveLoose(game, 0, 1);
    expect(moved.ok).toBe(true);
    expect(moved.state.board[0]).toBeNull();
    expect(moved.state.board[1].letter).toBe("A");
  });

  it("peels a single letter when the remainder is still a word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(18) });
    game.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "T", locked: true, id: 2, group: 1 },
      { letter: "E", locked: true, id: 3, group: 1 },
      null,
    ];
    const peeled = unweldAt(game, 2, words);
    expect(peeled.ok).toBe(true);
    expect(wordRuns(peeled.state.board).map((run) => run.text)).toEqual(["AT", "E"]);
    expect(peeled.state.pendingPeel).toEqual({ id: 3, letter: "E" });
    expect(pendingPeelSlot(peeled.state)).toBe(2);
    expect(endRound(peeled.state, words).ok).toBe(false);
    expect(slideWord(peeled.state, 0, 1).ok).toBe(false);
  });

  it("refuses to peel a letter when the remainder is not a word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(19) });
    game.board = [
      { letter: "R", locked: true, id: 1, group: 1 },
      { letter: "O", locked: true, id: 2, group: 1 },
      { letter: "A", locked: true, id: 3, group: 1 },
      { letter: "D", locked: true, id: 4, group: 1 },
    ];
    const peeled = unweldAt(game, 3, words);
    expect(peeled.ok).toBe(false);
    expect(peeled.error).toMatch(/too short|not a legal unweld/);
  });

  it("slides a peeled letter through adjacent gaps and welds it onto a word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(20) });
    game.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "T", locked: true, id: 2, group: 1 },
      { letter: "E", locked: true, id: 3, group: 1 },
      null,
      null,
      { letter: "G", locked: true, id: 4, group: 2 },
      { letter: "O", locked: true, id: 5, group: 2 },
    ];
    let next = unweldAt(game, 2, words).state;
    expect(slideWord(next, 2, 1).ok).toBe(true);
    next = slideWord(next, 2, 1).state;
    expect(next.board.map((slot) => slot?.letter || "_").join("")).toBe("AT_E_GO");
    expect(slideWord(next, 3, 1).ok).toBe(true);
    next = slideWord(next, 3, 1).state;
    expect(next.board.map((slot) => slot?.letter || "_").join("")).toBe("AT__EGO");
    const welded = weldAt(next, 4, words);
    expect(welded.ok).toBe(true);
    expect(welded.state.pendingPeel).toBeNull();
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["AT", "EGO"]);
    expect(endRound(welded.state, words).ok).toBe(true);
  });

  it("welds a peeled letter onto another letter as a 2-letter word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(21) });
    game.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "T", locked: true, id: 2, group: 1 },
      { letter: "E", locked: true, id: 3, group: 1 },
      null,
      { letter: "L", locked: false, id: 4, group: null },
    ];
    const peeled = unweldAt(game, 2, words);
    expect(peeled.ok).toBe(true);
    const slid = slideWord(peeled.state, 2, 1);
    expect(slid.ok).toBe(true);
    const welded = weldAt(slid.state, 3, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["AT", "EL"]);
    expect(welded.state.pendingPeel).toBeNull();
  });

  it("peels a letter from the left end of a word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(22) });
    game.board = [
      { letter: "S", locked: true, id: 1, group: 1 },
      { letter: "L", locked: true, id: 2, group: 1 },
      { letter: "I", locked: true, id: 3, group: 1 },
      { letter: "P", locked: true, id: 4, group: 1 },
    ];
    const peeled = unweldAt(game, 1, words);
    expect(peeled.ok).toBe(true);
    expect(wordRuns(peeled.state.board).map((run) => run.text)).toEqual(["S", "LIP"]);
    expect(peeled.state.pendingPeel.letter).toBe("S");
  });

  it("lets a rack letter be placed while a peel is waiting to weld", () => {
    const game = createGame({ mode: "easy", rng: seededRng(23) });
    game.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "N", locked: true, id: 2, group: 1 },
      null,
      { letter: "Y", locked: true, id: 3, group: 2 },
    ];
    game.rack = ["B"];
    game.nextGroup = 3;
    game.pendingPeel = { id: 3, letter: "Y" };
    const placed = placeFromRack(game, 0, 2);
    expect(placed.ok).toBe(true);
    expect(placed.state.board.map((slot) => slot?.letter || "_").join("")).toBe("ANBY");
    expect(placed.state.pendingPeel).toEqual({ id: 3, letter: "Y" });
  });

  it("slides a word across more than one empty cell", () => {
    const game = createGame({ mode: "easy", rng: seededRng(24) });
    game.board = [
      { letter: "T", locked: true, id: 1, group: 1 },
      { letter: "O", locked: true, id: 2, group: 1 },
      { letter: "P", locked: true, id: 3, group: 1 },
      null,
      null,
      null,
    ];
    const slid = slideWordTo(game, 0, 5);
    expect(slid.ok).toBe(true);
    expect(slid.state.board.map((slot) => slot?.letter || "_").join("")).toBe("___TOP");
  });

  it("deselects a rack letter when it is clicked again", () => {
    const game = createGame({ mode: "easy", rng: seededRng(28) });
    const selected = selectRack(game, 0);
    expect(selected.selected).toEqual({ type: "rack", rackIndex: 0 });
    expect(selectRack(selected, 0).selected).toBeNull();
  });

  it("inserts a rack letter by shifting words toward the nearest gap", () => {
    const game = createGame({ mode: "easy", rng: seededRng(29) });
    game.board = [
      { letter: "P", locked: true, id: 1, group: 1 },
      { letter: "A", locked: true, id: 2, group: 1 },
      { letter: "N", locked: true, id: 3, group: 1 },
      null,
      { letter: "D", locked: true, id: 4, group: 2 },
      { letter: "O", locked: true, id: 5, group: 2 },
      { letter: "E", locked: true, id: 6, group: 3 },
    ];
    game.rack = ["B"];
    game.nextGroup = 4;
    game.pendingPeel = { id: 6, letter: "E" };
    const inserted = insertFromRack(game, 0, 6);
    expect(inserted.ok).toBe(true);
    expect(inserted.state.board.map((slot) => slot?.letter || "_").join("")).toBe("PANDOBE");
    const welded = weldAt(inserted.state, 5, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["PAN", "DO", "BE"]);
  });

  it("shifts a chain of words to open a middle slot", () => {
    const game = createGame({ mode: "easy", rng: seededRng(30) });
    game.board = [
      { letter: "T", locked: true, id: 1, group: 1 },
      { letter: "O", locked: true, id: 2, group: 1 },
      null,
      { letter: "P", locked: true, id: 3, group: 2 },
      { letter: "A", locked: true, id: 4, group: 2 },
      { letter: "N", locked: true, id: 5, group: 2 },
      { letter: "D", locked: true, id: 6, group: 3 },
      { letter: "O", locked: true, id: 7, group: 3 },
      { letter: "E", locked: true, id: 8, group: 4 },
    ];
    game.rack = ["B"];
    const inserted = insertFromRack(game, 0, 8);
    expect(inserted.ok).toBe(true);
    expect(inserted.state.board.map((slot) => slot?.letter || "_").join("")).toBe("TOPANDOBE");
  });

  it("refuses to insert when no gap can absorb the shift", () => {
    const game = createGame({ mode: "easy", rng: seededRng(31) });
    game.board = [
      { letter: "D", locked: true, id: 1, group: 1 },
      { letter: "O", locked: true, id: 2, group: 1 },
      { letter: "E", locked: true, id: 3, group: 2 },
    ];
    game.rack = ["B"];
    expect(insertFromRack(game, 0, 2).ok).toBe(false);
  });

  it("refuses to insert inside a word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(33) });
    game.board = [
      null,
      { letter: "S", locked: true, id: 1, group: 1 },
      { letter: "H", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 2 },
      { letter: "O", locked: true, id: 4, group: 2 },
      { letter: "P", locked: true, id: 5, group: 2 },
      null,
    ];
    game.rack = ["E"];
    const inserted = insertFromRack(game, 0, 2);
    expect(inserted.ok).toBe(false);
    expect(inserted.error).toMatch(/split a word/);
    expect(game.board.map((slot) => slot?.letter || "_").join("")).toBe("_SHTOP_");
  });

  it("inserts at a split without welding or splitting neighboring words", () => {
    const game = createGame({ mode: "easy", rng: seededRng(34) });
    game.board = [
      null,
      { letter: "S", locked: true, id: 1, group: 1 },
      { letter: "H", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 2 },
      { letter: "O", locked: true, id: 4, group: 2 },
      { letter: "P", locked: true, id: 5, group: 2 },
      null,
    ];
    game.rack = ["E"];
    const inserted = insertFromRack(game, 0, 3);
    expect(inserted.ok).toBe(true);
    expect(inserted.state.board.map((slot) => slot?.letter || "_").join("")).toBe("SHETOP_");
    expect(wordRuns(inserted.state.board).map((run) => run.text)).toEqual(["SH", "E", "TOP"]);
    expect(inserted.state.board.find((slot) => slot?.letter === "E")?.locked).toBe(false);
  });

  it("welds a letter to the left word when the right pair is not a word", () => {
    const game = createGame({ mode: "easy", rng: seededRng(35) });
    game.board = [
      { letter: "S", locked: true, id: 1, group: 1 },
      { letter: "H", locked: true, id: 2, group: 1 },
      { letter: "E", locked: false, fresh: true, id: 3, group: null },
      { letter: "T", locked: true, id: 4, group: 2 },
      { letter: "O", locked: true, id: 5, group: 2 },
      { letter: "P", locked: true, id: 6, group: 2 },
    ];
    const welded = weldAt(game, 2, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["SHE", "TOP"]);
  });

  it("inserts B before a peeled E by shifting DO aside, then welds BE", () => {
    const game = createGame({ mode: "easy", rng: seededRng(32) });
    game.board = [
      { letter: "P", locked: true, id: 1, group: 1 },
      { letter: "A", locked: true, id: 2, group: 1 },
      { letter: "N", locked: true, id: 3, group: 1 },
      null,
      { letter: "D", locked: true, id: 4, group: 2 },
      { letter: "O", locked: true, id: 5, group: 2 },
      { letter: "E", locked: true, id: 6, group: 3 },
      { letter: "O", locked: true, id: 7, group: 4 },
      { letter: "A", locked: true, id: 8, group: 4 },
      { letter: "T", locked: true, id: 9, group: 4 },
      { letter: "E", locked: true, id: 10, group: 4 },
      { letter: "R", locked: true, id: 11, group: 4 },
    ];
    game.rack = ["B"];
    game.nextGroup = 5;
    game.pendingPeel = { id: 6, letter: "E" };
    const inserted = insertFromRack(game, 0, 6);
    expect(inserted.ok).toBe(true);
    expect(inserted.state.board.map((slot) => slot?.letter || "_").join("")).toBe("PANDOBEOATER");
    expect(inserted.state.board.find((slot) => slot?.letter === "B")?.locked).toBe(false);
    const welded = weldAt(inserted.state, 5, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["PAN", "DO", "BE", "OATER"]);
    expect(welded.state.pendingPeel).toBeNull();
  });

  it("inserts at a packed end by shifting toward a gap", () => {
    const game = createGame({ mode: "easy", rng: seededRng(27) });
    game.board = [
      null,
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "T", locked: true, id: 2, group: 1 },
    ];
    game.rack = ["E"];
    const inserted = insertFromRack(game, 0, 3);
    expect(inserted.ok).toBe(true);
    expect(inserted.state.board.map((slot) => slot?.letter || "_").join("")).toBe("ATE");
    expect(wordRuns(inserted.state.board).map((run) => run.text)).toEqual(["AT", "E"]);
  });
});
