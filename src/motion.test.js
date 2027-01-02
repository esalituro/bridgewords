import { describe, expect, it } from "vitest";
import { describeMotion } from "./motion.js";

function tile(letter, id, extra = {}) {
  return { letter, id, locked: false, group: null, ...extra };
}

function game(board, extra = {}) {
  return {
    board,
    score: 0,
    round: 1,
    status: "playing",
    ...extra,
  };
}

describe("board motion", () => {
  it("marks a newly placed tile as dropped", () => {
    const before = game([null, null, null]);
    const after = game([tile("A", 1, { fresh: true }), null, null]);
    expect(describeMotion(before, after).dropped).toEqual([1]);
  });

  it("records how far a tile slid", () => {
    const before = game([tile("A", 1), null, null]);
    const after = game([null, tile("A", 1), null]);
    expect(describeMotion(before, after).slid).toEqual({ 1: 1 });
  });

  it("marks tiles that locked during a weld", () => {
    const before = game([tile("A", 1), tile("T", 2), null]);
    const after = game([
      tile("A", 1, { locked: true, group: 1 }),
      tile("T", 2, { locked: true, group: 1 }),
      null,
    ]);
    expect(describeMotion(before, after).welded).toEqual([1, 2]);
  });

  it("treats a scored round as growth and skips drop or weld flashes", () => {
    const before = game([tile("A", 1), tile("T", 2), null], { score: 0, round: 1 });
    const after = game(
      [null, tile("A", 1, { locked: true, group: 1 }), tile("T", 2, { locked: true, group: 1 }), null, null],
      { score: 4, round: 2 },
    );
    const motion = describeMotion(before, after);
    expect(motion.grew).toBe(true);
    expect(motion.scoreFrom).toBe(0);
    expect(motion.scoreTo).toBe(4);
    expect(motion.dropped).toEqual([]);
    expect(motion.welded).toEqual([]);
  });

  it("marks a collapse", () => {
    const before = game([tile("A", 1, { locked: true }), null, null, null, null]);
    const after = game(before.board, { status: "collapsed" });
    expect(describeMotion(before, after).collapse).toBe(true);
  });
});
