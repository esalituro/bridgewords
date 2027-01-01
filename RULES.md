# BridgeWords rules

First playable version. Local only.

## Goal

Keep a growing letter bridge standing. Make words, manage gaps, and score as high as you can before the bridge collapses.

## Setup

- Easy mode uses a minimum word length of 2. Harder mode and Seams mode use 3. Adjacent new letters stitch into a pair in Easy mode and into a triad in Harder and Seams mode.
- Seams mode uses a minimum word length of 3. After each round it adds one empty slot at each end and opens a gap where two words are touching.
- The bridge starts with 3 empty slots.
- You hold a rack of 7 letters, drawn from a Scrabble-style bag.
- The play dictionary is ENABLE. When a round ends, every letter on the bridge must belong to a dictionary word.

## Round

1. Drag a rack tile into an empty channel cell, or onto a split between touching words or at a packed word edge. A split insert shifts neighboring words as whole groups toward the nearest gap. The new tile stays loose until you weld it.
2. Letters placed this round may be dragged to another empty cell or back to the rack.
3. Letters from earlier rounds stay inside their words. Drag a word group through empty channel cells to slide it.
4. Adjacent words may touch. They stay separate unless you weld them.
5. Use the join between two touching groups to weld them if the combined string is a legal word. A single letter may be welded onto touching letters. If the neighboring pair is not a word, weld may join a longer touching sequence of groups when that sequence is a legal word, including two new letters on the same word. In Harder and Seams mode a weld must make a word of at least 3 letters. A leftover shorter than the minimum length is an orphan and must be welded or completed before the round can end.
6. Use a join inside a word to split there. The split includes any newly placed letters touching that word. Both pieces must be legal words, or one piece may be a single letter if the remaining piece is still a legal word. Neighboring locked words stay out of that split. A peeled letter stays on the bridge and may slide only into an adjacent gap. During that peel you may still drop rack tiles into the channel. The round cannot end until the peeled letter is welded onto a touching letter or word. In Easy mode that weld may make a 2-letter word.
7. During a round, short leftovers and unfinished strings may sit on the bridge from placement. End the round only when every word is legal and the bridge has fewer than 5 empty slots.

## Growth and collapse

- After a successful round in Easy or Harder mode, the bridge grows by 2: one empty slot at each end.
- After a successful round in Seams mode, the bridge adds one empty slot at each end and opens a gap where two words are touching. Gaps that are already open stay as they are.
- Too many small words in Seams mode can open more gaps than a rack of 7 can fill.
- Each empty slot adds 1 sag.
- If you try to end a round with 5 or more empty slots, the bridge collapses and the game ends.
- The rack refills toward 7 after a successful round.

## Scoring

- Score the words on the bridge at the end of the round.
- Each word scores its Scrabble letter values, plus 1 extra point per letter.
- Round scores add to a running total.

## Later

- Challenge unrecognized words against a larger list, then Wiktionary.
- Tune the collapse number after playtesting.
