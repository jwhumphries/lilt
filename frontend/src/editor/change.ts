export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

/** The one range that turns `before` into `after`. */
export function smallestChange(before: string, after: string): TextChange {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start++;
  if (splitsPair(before, start) || splitsPair(after, start)) start--;

  let end = 0;
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) {
    end++;
  }
  if (
    splitsPair(before, before.length - end) ||
    splitsPair(after, after.length - end)
  ) {
    end--;
  }
  return {
    from: start,
    to: before.length - end,
    insert: after.slice(start, after.length - end),
  };
}

/** True between the two halves of an emoji or another astral character. */
function splitsPair(text: string, at: number): boolean {
  return (
    /[\uD800-\uDBFF]/.test(text[at - 1] ?? '') &&
    /[\uDC00-\uDFFF]/.test(text[at] ?? '')
  );
}
