import {LineFace} from './LineFace';
import type {RowGroup} from './rows';
import {StanzaName} from './StanzaName';

/** A whole stanza as it looks while it is dragged. */
export function StanzaFace({heading, lines}: RowGroup) {
  return (
    <div className="border-2 border-primary bg-wash px-3 py-[10px]">
      <div className="px-[14px] pb-1 text-[16px] text-muted">
        <StanzaName heading={heading} />
      </div>
      {lines.map(({id, rhyme, ...line}) => (
        <div key={id} className="my-[5px] border-2 border-base-300 bg-raised">
          <LineFace {...line} letter={rhyme?.letter} color={rhyme?.color} />
        </div>
      ))}
    </div>
  );
}
