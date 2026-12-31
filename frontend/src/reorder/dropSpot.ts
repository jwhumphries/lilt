import type {Spot} from './moves';

/** Something the dragged item can go before or after. */
export interface Slot {
  kind: 'stanza' | 'name' | 'line';
  held: boolean;
  top: number;
  height: number;
}

/**
 * Where the dragged item belongs: past every slot whose middle its leading
 * edge has crossed. `slots` are in page order, the dragged item's included.
 */
export function dropSpot(slots: Slot[], top: number, bottom: number): Spot {
  const held = slots.findIndex(slot => slot.held);
  const passed = slots.filter((slot, i) => {
    const middle = slot.top + slot.height / 2;
    return i !== held && (i < held ? top : bottom) > middle;
  });
  if (slots[held]?.kind === 'stanza') {
    return {stanza: passed.length, line: null};
  }
  const name = passed.findLastIndex(({kind}) => kind === 'name');
  if (name < 0) return {stanza: 0, line: 0};
  return {
    stanza: passed.filter(({kind}) => kind === 'name').length - 1,
    line: passed.length - 1 - name,
  };
}
