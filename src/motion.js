function tileMap(board) {
  const tiles = new Map();
  board.forEach((slot, index) => {
    if (slot) tiles.set(slot.id, { index, locked: Boolean(slot.locked) });
  });
  return tiles;
}

export function emptyMotion() {
  return {
    dropped: [],
    slid: {},
    welded: [],
    collapse: false,
    grew: false,
    scoreFrom: 0,
    scoreTo: 0,
  };
}

export function describeMotion(before, after) {
  const motion = emptyMotion();
  if (!before || !after) return motion;

  motion.scoreFrom = before.score;
  motion.scoreTo = after.score;

  if (after.status === "collapsed" && before.status !== "collapsed") {
    motion.collapse = true;
    return motion;
  }

  if (after.round !== before.round) {
    motion.grew = after.score !== before.score || after.board.length !== before.board.length;
    return motion;
  }

  const previous = tileMap(before.board);
  after.board.forEach((slot, index) => {
    if (!slot) return;
    const prior = previous.get(slot.id);
    if (!prior) {
      motion.dropped.push(slot.id);
      return;
    }
    if (prior.index !== index) motion.slid[slot.id] = index - prior.index;
    if (!prior.locked && slot.locked) motion.welded.push(slot.id);
  });
  return motion;
}
