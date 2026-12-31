export interface Token {
  from: number;
  to: number;
  text: string;
}

const TOKEN =
  /['’]?(?:[\p{L}\p{N}]\p{M}*)+(?:['’](?:[\p{L}\p{N}]\p{M}*)+)*['’]?/gu;

export function tokenize(line: string): Token[] {
  return Array.from(line.matchAll(TOKEN), ({0: text, index}) => ({
    from: index,
    to: index + text.length,
    text,
  }));
}

export function normalize(word: string): string {
  return word
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '');
}
