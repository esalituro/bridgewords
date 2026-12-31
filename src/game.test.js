import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseWordList } from "./dictionary.js";
import {
  COLLAPSE_AT,
  createGame,
  emptyCount,
  endRound,
  letterRuns,
  lockedGroups,
  wordRuns,
  moveLoose,
  placeFromRack,
  returnToRack,
  scoreBoard,
  slideWord,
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

describe("BridgeWords engine", () => {
  it("starts with a 3-slot bridge and a rack of 7", () => {
    const easy = createGame({ mode: "easy", rng: seededRng() });
    const hard = createGame({ mode: "hard", rng: seededRng() });
    expect(easy.board).toHaveLength(3);
    expect(hard.board).toHaveLength(3);
    expect(easy.rack).toHaveLength(7);
    expect(easy.minLen).toBe(2);
    expect(hard.minLen).toBe(3);
  });

  it("scores a legal end-of-round bridge and grows from the edges", () => {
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

  it("unwelds HOTS beside MAW so EH and TOTS can be made", () => {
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
      null,
    ];
    game.rack = ["T", "X", "X", "X", "X", "X"];
    expect(wordRuns(game.board).map((run) => run.text)).toEqual(["MAW", "E", "HOTS"]);

    const split = unweldAt(game, 5, words);
    expect(split.ok).toBe(true);
    expect(wordRuns(split.state.board).map((run) => run.text)).toEqual(["MAW", "EH", "OTS"]);

    const slid = slideWord(split.state, 5, 1);
    expect(slid.ok).toBe(true);
    const placed = placeFromRack(slid.state, 0, 5);
    expect(placed.ok).toBe(true);
    const welded = weldAt(placed.state, 5, words);
    expect(welded.ok).toBe(true);
    expect(wordRuns(welded.state.board).map((run) => run.text)).toEqual(["MAW", "EH", "TOTS"]);

    const ended = endRound(welded.state, words);
    expect(ended.ok).toBe(true);
    expect(ended.state.score).toBe(wordScore("MAW") + wordScore("EH") + wordScore("TOTS"));
  });

  it("lets unweld leave a short leftover that still needs welding", () => {
    const game = createGame({ mode: "easy", rng: seededRng(13) });
    game.board = [
      { letter: "H", locked: true, id: 1, group: 1 },
      { letter: "O", locked: true, id: 2, group: 1 },
      { letter: "T", locked: true, id: 3, group: 1 },
      { letter: "S", locked: true, id: 4, group: 1 },
    ];
    const split = unweldAt(game, 1, words);
    expect(split.ok).toBe(true);
    expect(wordRuns(split.state.board).map((run) => run.text)).toEqual(["H", "OTS"]);
    expect(validateBoard(split.state, words)).toMatch(/shorter than 2/);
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

  it("moves a loose letter into a gap", () => {
    let game = fillRack(createGame({ mode: "easy", rng: seededRng(9) }), "ATXXXXX");
    game = placeFromRack(game, 0, 0).state;
    const moved = moveLoose(game, 0, 1);
    expect(moved.ok).toBe(true);
    expect(moved.state.board[0]).toBeNull();
    expect(moved.state.board[1].letter).toBe("A");
  });
});
