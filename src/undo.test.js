import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseWordList } from "./dictionary.js";
import {
  COLLAPSE_AT,
  createGame,
  endRound,
  moveLoose,
  placeFromRack,
} from "./game.js";
import { recordRoundMove, undoRoundMove } from "./undo.js";

const words = parseWordList(readFileSync(new URL("../public/words.txt", import.meta.url), "utf8"));

function seededRng(seed = 1) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function boardText(game) {
  return game.board.map((slot) => slot?.letter || "_").join("");
}

describe("current-round undo", () => {
  it("restores the board and rack after a placement", () => {
    let game = createGame({ mode: "easy", rng: seededRng(41) });
    game.rack = ["A", "T", "X", "X", "X", "X", "X"];
    let stack = [];

    const placed = placeFromRack(game, 0, 0);
    stack = recordRoundMove(stack, game, placed);
    game = placed.state;
    expect(boardText(game)).toBe("A__");
    expect(game.rack[0]).toBe("T");

    const undone = undoRoundMove(stack);
    expect(boardText(undone.state)).toBe("___");
    expect(undone.state.rack).toEqual(["A", "T", "X", "X", "X", "X", "X"]);
    expect(undone.stack).toEqual([]);
  });

  it("walks back through a move and ignores a failed move", () => {
    let game = createGame({ mode: "easy", rng: seededRng(42) });
    game.rack = ["A", "T", "X", "X", "X", "X", "X"];
    let stack = [];

    let result = placeFromRack(game, 0, 0);
    stack = recordRoundMove(stack, game, result);
    game = result.state;

    result = placeFromRack(game, 0, 2);
    stack = recordRoundMove(stack, game, result);
    game = result.state;
    expect(boardText(game)).toBe("A_T");

    const failed = placeFromRack(game, 0, 2);
    stack = recordRoundMove(stack, game, failed);
    expect(failed.ok).toBe(false);
    expect(stack).toHaveLength(2);

    result = moveLoose(game, 2, 1);
    stack = recordRoundMove(stack, game, result);
    game = result.state;
    expect(boardText(game)).toBe("AT_");

    let undone = undoRoundMove(stack);
    expect(boardText(undone.state)).toBe("A_T");

    undone = undoRoundMove(undone.stack);
    expect(boardText(undone.state)).toBe("A__");
  });

  it("clears undo after a successful round and restores a collapse", () => {
    let game = createGame({ mode: "easy", rng: seededRng(43) });
    game.rack = ["A", "T", "X", "X", "X", "X", "X"];
    let stack = [];

    let result = placeFromRack(game, 0, 0);
    stack = recordRoundMove(stack, game, result);
    game = result.state;
    result = placeFromRack(game, 0, 1);
    stack = recordRoundMove(stack, game, result);
    game = result.state;
    const scored = endRound(game, words);
    stack = recordRoundMove(stack, game, scored);
    expect(scored.ok).toBe(true);
    expect(stack).toEqual([]);
    expect(undoRoundMove(stack).state).toBeNull();

    game = createGame({ mode: "easy", rng: seededRng(44) });
    game.board = Array.from({ length: COLLAPSE_AT + 2 }, () => null);
    game.board[0] = { letter: "A", locked: true, id: 1, group: 1 };
    game.board[1] = { letter: "T", locked: true, id: 2, group: 1 };
    stack = [];
    const collapsed = endRound(game, words);
    stack = recordRoundMove(stack, game, collapsed);
    expect(collapsed.ok).toBe(false);
    expect(collapsed.state.status).toBe("collapsed");

    const restored = undoRoundMove(stack);
    expect(restored.state.status).toBe("playing");
    expect(boardText(restored.state)).toBe("AT_____");

    game = createGame({ mode: "easy", rng: seededRng(45) });
    game.board = [
      { letter: "A", locked: true, id: 1, group: 1 },
      { letter: "T", locked: true, id: 2, group: 1 },
      null,
      null,
      null,
    ];
    stack = [];
    const grownCollapse = endRound(game, words);
    stack = recordRoundMove(stack, game, grownCollapse);
    expect(grownCollapse.state.status).toBe("collapsed");
    expect(undoRoundMove(stack).state.board.map((slot) => slot?.letter || "_").join("")).toBe("AT___");
  });
});
