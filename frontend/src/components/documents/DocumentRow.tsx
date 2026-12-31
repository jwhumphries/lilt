import {useRef} from 'react';
import type {DocumentSummary} from '../../api/types';
import {ItemMenu} from '../../reorder/ItemMenu';
import type {MenuItem} from '../../reorder/ItemMenu';
import {PageLink} from '../PageLink';
import {count, shownTitle} from './documentText';
import {tagColor} from './tagColors';
import {updatedText} from './updatedText';

interface DocumentRowProps {
  document: DocumentSummary;
  selected: boolean;
  now: Date;
  menu: MenuItem[];
  onSelect: () => void;
}

export function DocumentRow({
  document,
  selected,
  now,
  menu,
  onSelect,
}: DocumentRowProps) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const {id, tags, lineCount, updatedAt} = document;
  const title = shownTitle(document);
  const tabIndex = selected ? 0 : -1;

  return (
    <li
      data-selected={selected ? '' : undefined}
      className="flex scroll-my-6 border-2 border-transparent border-b-base-300 data-selected:border-base-content"
      onFocus={onSelect}
    >
      {/* The selected row's border is what shows its focus. */}
      <PageLink
        ref={linkRef}
        to={`/documents/${id}`}
        tabIndex={tabIndex}
        className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_fit-content(240px)_90px_110px] items-baseline gap-x-5 gap-y-1 py-[13px] pl-3.5 font-body text-muted lining-nums tabular-nums outline-none narrow:grid-cols-[minmax(0,1fr)_auto_auto]"
        onClick={onSelect}
      >
        <span className="font-display text-[19px] font-semibold wrap-anywhere text-base-content narrow:col-span-full">
          {title}
        </span>{' '}
        <span className="flex flex-wrap justify-end gap-x-3 narrow:justify-start">
          {tags.map(tag => (
            <span
              key={tag.id}
              className="wrap-anywhere"
              style={{color: tagColor(tag.color)}}
            >
              {tag.name}{' '}
            </span>
          ))}
        </span>{' '}
        <span className="text-right">{count(lineCount, 'line')}</span>{' '}
        <time
          dateTime={updatedAt}
          title={new Date(updatedAt).toLocaleString('en-GB')}
          className="text-right"
        >
          {updatedText(updatedAt, now)}
        </time>
      </PageLink>
      <div className="relative mr-7 w-0">
        <ItemMenu
          items={menu}
          label={`Actions for ${title}`}
          tabIndex={tabIndex}
          onClose={() => linkRef.current?.focus()}
        />
      </div>
    </li>
  );
}
