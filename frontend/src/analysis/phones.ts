export function isVowel(phone: string): boolean {
  return /\d$/.test(phone);
}

export function countVowels(phones: string[]): number {
  return phones.filter(isVowel).length;
}

export function rhymeKey(phones: string[]): string {
  let start = phones.findLastIndex(phone => /[12]$/.test(phone));
  if (start < 0) start = phones.findLastIndex(isVowel);
  return phones
    .slice(Math.max(start, 0))
    .map(phone => phone.replace(/\d$/, ''))
    .join(' ');
}
