/**
 * Whether an event is this key, in CodeMirror's notation: 'Alt-1', 'Alt-s',
 * 'Mod-k', 'Mod-Shift-z'.
 */
export function matchesKey(event: KeyboardEvent, key: string): boolean {
  if (event.isComposing) return false;
  const [name = '', ...modifiers] = key.split('-').reverse();
  const mac = isMac();
  const mod = modifiers.includes('Mod');
  const alt = modifiers.includes('Alt');
  if (
    event.altKey !== alt ||
    event.shiftKey !== modifiers.includes('Shift') ||
    event.metaKey !== (mod && mac) ||
    event.ctrlKey !== (mod && !mac)
  ) {
    return false;
  }
  if (!alt) return event.key.toLowerCase() === name;
  // Firefox reports AltGraph for the Option key.
  if (!mac && event.getModifierState('AltGraph')) return false;
  return (
    event.code === (/\d/.test(name) ? 'Digit' : 'Key') + name.toUpperCase()
  );
}

const arrows: Record<string, string> = {ArrowUp: '↑', ArrowDown: '↓'};

/** 'Alt-1' as '⌥1' on a Mac and 'Alt+1' elsewhere. */
export function keyHint(key: string): string {
  const parts = key
    .split('-')
    .map(part => arrows[part] ?? part.replace(/^[a-z]$/, upper));
  if (!isMac()) return parts.join('+').replace('Mod', 'Ctrl');
  return parts
    .join('')
    .replace('Mod', '⌘')
    .replace('Alt', '⌥')
    .replace('Shift', '⇧');
}

function upper(letter: string) {
  return letter.toUpperCase();
}

export function isMac() {
  return /Mac|iPhone|iPad/.test(navigator.userAgent);
}
