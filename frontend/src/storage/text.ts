import type {DocumentText} from '../api/document';
import {maxTitleLength} from '../editor/limits';

export type {DocumentText};

export function textOf({
  title,
  content,
  scratchpad,
}: DocumentText): DocumentText {
  return {title, content, scratchpad};
}

export function sameText(a: DocumentText, b: DocumentText) {
  return (
    a.title === b.title &&
    a.content === b.content &&
    a.scratchpad === b.scratchpad
  );
}

export function isBlank({title, content, scratchpad}: DocumentText) {
  return (title + content + scratchpad).trim() === '';
}

export function copyTitle(title: string) {
  const suffix = ' (other copy)';
  const start = Array.from(title || 'Untitled');
  return start.slice(0, maxTitleLength - suffix.length).join('') + suffix;
}

/** Tells texts apart without keeping them: a 53-bit hash (cyrb53). */
export function fingerprint(text: DocumentText): string {
  const input = JSON.stringify([text.title, text.content, text.scratchpad]);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const unit = input.charCodeAt(i);
    a = Math.imul(a ^ unit, 2654435761);
    b = Math.imul(b ^ unit, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507);
  a ^= Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507);
  b ^= Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Works on plain http too, where `crypto.randomUUID` is missing. */
export function randomKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
