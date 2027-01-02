import { cloneState } from "./game.js";

export function recordRoundMove(stack, before, result) {
  if (result.ok && result.state.round !== before.round) return [];
  if (result.ok || result.state.status === "collapsed") {
    return [...stack, cloneState(before)];
  }
  return stack;
}

export function undoRoundMove(stack) {
  if (stack.length === 0) return { stack, state: null };
  return {
    stack: stack.slice(0, -1),
    state: cloneState(stack[stack.length - 1]),
  };
}
