import type {DocumentSummary} from '../../api/types';

export function shownTitle({title}: DocumentSummary): string {
  return title.trim() || 'Untitled';
}

/** Those with every typed word somewhere in the title or a tag. */
export function filterDocuments(documents: DocumentSummary[], filter: string) {
  const words = filter.toLowerCase().split(/\s+/);
  return documents.filter(document => {
    const texts = [shownTitle(document), ...document.tags.map(t => t.name)];
    return words.every(word =>
      texts.some(text => text.toLowerCase().includes(word)),
    );
  });
}

export function count(number: number, noun: string): string {
  return `${number} ${noun}${number === 1 ? '' : 's'}`;
}
