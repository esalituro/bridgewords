# BridgeWords rules

First playable version. Local only.

## Goal

Keep a growing letter bridge standing. Make words, manage gaps, and score as high as you can before the bridge collapses.

## Setup

- Easy mode uses a minimum word length of 2. Harder mode uses 3.
- The bridge starts with 3 empty slots.
- You hold a rack of 7 letters, drawn from a Scrabble-style bag.
- The play dictionary is ENABLE. When a round ends, every letter on the bridge must belong to a dictionary word.

## Round

1. Place letters from your rack into empty slots.
2. Letters placed this round may be moved or returned to the rack.
3. Letters from earlier rounds stay inside their words. Those words may slide only through empty slots.
4. Adjacent words may touch. They stay separate unless you weld them.
5. Weld joins touching words or leftover letters if the combined string is a legal word. A leftover shorter than the minimum length is an orphan and must be welded or completed before the round can end.
6. Unweld splits the selected word, plus any newly placed letters touching it. Click the first letter of the right-hand piece, then unweld. Neighboring locked words stay out of that split. A piece may be a short leftover or an unfinished string; those must be welded or completed before the round can end.
7. During a round, short leftovers and unfinished strings may sit on the bridge. End the round only when every word is legal and the bridge has fewer than 5 empty slots.

## Growth and collapse

- After a successful round, the bridge grows by 2: one empty slot at each end.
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
