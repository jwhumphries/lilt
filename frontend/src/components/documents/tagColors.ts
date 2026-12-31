export const tagColors = [
  {color: null, name: 'None'},
  {color: 1, name: 'Violet'},
  {color: 2, name: 'Amber'},
  {color: 3, name: 'Teal'},
  {color: 4, name: 'Rose'},
  {color: 5, name: 'Green'},
  {color: 6, name: 'Blue'},
];

/** Without a colour, a tag takes that of the text around it. */
export function tagColor(color: number | null): string | undefined {
  return color === null ? undefined : `var(--rhyme-${color})`;
}
