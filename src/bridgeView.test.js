import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bridgeHtml } from "./bridgeView.js";
import { parseWordList } from "./dictionary.js";
import { LETTER_VALUES } from "./game.js";

const words = parseWordList(readFileSync(new URL("../public/words.txt", import.meta.url), "utf8"));

describe("bridge word markers", () => {
  it("labels a single word and keeps empty slots outside it", () => {
    const html = bridgeHtml(
      [
        null,
        { letter: "A", locked: true, id: 1, group: 1 },
        { letter: "T", locked: true, id: 2, group: 1 },
        null,
      ],
      null,
      LETTER_VALUES,
    );
    expect(html).toContain('data-word="AT"');
    expect(html).toContain('aria-label="Word AT"');
    expect(html.match(/class="slot/g)).toHaveLength(2);
  });

  it("marks touching words as separate groups", () => {
    const html = bridgeHtml(
      [
        { letter: "R", locked: true, id: 1, group: 1 },
        { letter: "O", locked: true, id: 2, group: 1 },
        { letter: "E", locked: true, id: 3, group: 1 },
        { letter: "S", locked: true, id: 4, group: 1 },
        { letter: "L", locked: true, id: 5, group: 2 },
        { letter: "I", locked: true, id: 6, group: 2 },
        { letter: "P", locked: true, id: 7, group: 2 },
      ],
      { type: "slot", slotIndex: 4 },
      LETTER_VALUES,
    );
    expect(html).toContain('data-word="ROES"');
    expect(html).toContain('data-word="LIP"');
    expect(html).toContain('data-slot="4"');
    expect(html).toContain("selected");
    expect(html).toContain('data-weld="3"');
    expect(html).toContain('data-split="4"');
    expect(html).toContain('data-unweld="1"');
  });

  it("marks channel splits at packed edges when a gap is open", () => {
    const html = bridgeHtml(
      [
        null,
        { letter: "S", locked: true, id: 1, group: 1 },
        { letter: "H", locked: true, id: 2, group: 1 },
        { letter: "T", locked: true, id: 3, group: 2 },
        { letter: "O", locked: true, id: 4, group: 2 },
        { letter: "P", locked: true, id: 5, group: 2 },
      ],
      null,
      LETTER_VALUES,
    );
    expect(html).not.toContain('data-split="0"');
    expect(html).toContain('data-split="3"');
    expect(html).toContain('data-split="6"');
    expect(html.match(/class="slot/g)).toHaveLength(1);
  });

  it("marks letters added to the span this round", () => {
    const html = bridgeHtml(
      [
        { letter: "A", locked: true, id: 1, group: 1, fresh: false },
        { letter: "T", locked: false, id: 2, group: null, fresh: true },
      ],
      null,
      LETTER_VALUES,
    );
    expect(html).toContain('class="tile locked"');
    expect(html).toContain('class="tile loose fresh"');
  });

  it("marks a too-short leftover as an orphan", () => {
    const html = bridgeHtml(
      [
        { letter: "A", locked: false, id: 1, group: null },
        { letter: "O", locked: true, id: 2, group: 1 },
        { letter: "I", locked: true, id: 3, group: 1 },
        { letter: "L", locked: true, id: 4, group: 1 },
      ],
      null,
      LETTER_VALUES,
      2,
    );
    expect(html).toContain('class="word orphan"');
    expect(html).toContain("A · too short");
    expect(html).toContain('aria-label="Orphan A, too short"');
    expect(html).toContain('data-word="OIL"');
  });

  it("marks an unwelded leftover and an unfinished piece", () => {
    const html = bridgeHtml(
      [
        { letter: "M", locked: true, id: 1, group: 1 },
        { letter: "A", locked: true, id: 2, group: 1 },
        { letter: "W", locked: true, id: 3, group: 1 },
        { letter: "E", locked: true, id: 4, group: 2 },
        { letter: "H", locked: true, id: 5, group: 2 },
        { letter: "O", locked: true, id: 6, group: 3 },
        { letter: "T", locked: true, id: 7, group: 3 },
        { letter: "S", locked: true, id: 8, group: 3 },
      ],
      null,
      LETTER_VALUES,
      2,
      words,
    );
    expect(html).toContain('data-word="MAW"');
    expect(html).toContain('data-word="EH"');
    expect(html).toContain('class="word unknown"');
    expect(html).toContain("OTS · not a word");
    expect(html).toContain('aria-label="Unfinished OTS, not a word"');
  });

  it("keeps a 2-letter pair unstitched in harder mode", () => {
    const html = bridgeHtml(
      [
        { letter: "A", locked: false, id: 1, group: null },
        { letter: "T", locked: false, id: 2, group: null },
        null,
        { letter: "C", locked: false, id: 3, group: null },
        { letter: "A", locked: false, id: 4, group: null },
        { letter: "T", locked: false, id: 5, group: null },
      ],
      null,
      LETTER_VALUES,
      3,
      words,
    );
    expect(html).toContain('data-word="A"');
    expect(html).toContain('data-word="T"');
    expect(html).not.toContain('data-word="AT"');
    expect(html).toContain('data-word="CAT"');
    expect(html).toContain('aria-label="Word CAT"');
  });

  it("marks a newly dropped tile for the place animation", () => {
    const html = bridgeHtml(
      [{ letter: "A", locked: false, id: 4, group: null }, null, null],
      null,
      LETTER_VALUES,
      2,
      words,
      null,
      { dropped: [4], slid: {}, welded: [] },
    );
    expect(html).toContain("just-dropped");
  });

  it("marks a peeled letter waiting to be welded", () => {
    const html = bridgeHtml(
      [
        { letter: "A", locked: true, id: 1, group: 1 },
        { letter: "T", locked: true, id: 2, group: 1 },
        { letter: "E", locked: true, id: 3, group: 2 },
      ],
      { type: "slot", slotIndex: 2 },
      LETTER_VALUES,
      2,
      words,
      3,
    );
    expect(html).toContain('class="tile locked peel selected"');
    expect(html).toContain("E · too short");
  });
});
