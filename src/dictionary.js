export function parseWordList(text) {
  return new Set(
    text
      .split(/\s+/)
      .map((word) => word.trim().toUpperCase())
      .filter(Boolean),
  );
}

export function isWord(words, value) {
  return words.has(String(value).toUpperCase());
}
