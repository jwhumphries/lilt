import {useEffect, useRef, useState} from 'react';
import type {KeyboardEvent} from 'react';
import {useTagDocument} from '../../api/documentList';
import {useCreateTag, useTags} from '../../api/tags';
import type {DocumentSummary, Tag} from '../../api/types';
import {ModalDialog} from '../ModalDialog';
import {shownTitle} from './documentText';
import {LoadProblem} from './LoadProblem';
import {whyFailed, whyTagFailed} from './problems';
import {tagColor} from './tagColors';

interface TagPickerProps {
  document: DocumentSummary;
  /** The tag that gets the focus, if it is still there. */
  startAt: Tag | null;
  problem: string;
  onProblem: (problem: string) => void;
  onEdit: (tag: Tag) => void;
  onDelete: (tag: Tag) => void;
  onClose: () => void;
}

export function TagPicker({
  document,
  startAt,
  problem,
  onProblem,
  onEdit,
  onDelete,
  onClose,
}: TagPickerProps) {
  const {data: tags, error, refetch} = useTags();
  const tagDocument = useTagDocument();
  const createTag = useCreateTag();
  const [filter, setFilter] = useState('');
  const [reached, setReached] = useState<number | null>(startAt?.id ?? null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const name = filter.trim();
  const same = (text: string) => text.toLowerCase() === name.toLowerCase();
  const found =
    tags?.filter(tag => tag.name.toLowerCase().includes(name.toLowerCase())) ??
    [];
  const exact = found.find(tag => same(tag.name));
  // What Enter acts on while typing.
  const match = name ? (exact ?? found[0]) : undefined;
  const canCreate = tags !== undefined && name !== '' && !exact;
  const tabStop = found.find(({id}) => id === reached) ?? found[0];

  useEffect(() => {
    const entry = listRef.current?.querySelector<HTMLElement>('[data-start]');
    (entry ?? inputRef.current)?.focus();
  }, []);

  // A deleted tag takes the focus with it.
  useEffect(() => {
    if (!window.document.activeElement?.closest('dialog')) {
      inputRef.current?.focus();
    }
  }, [tags]);

  function has(tag: Tag) {
    return document.tags.some(({id}) => id === tag.id);
  }

  function setTag(tag: Tag, on: boolean) {
    onProblem('');
    tagDocument
      .mutateAsync({documentId: document.id, tag, on})
      .catch((error: unknown) =>
        onProblem(
          `“${tag.name}” was not ${on ? 'added' : 'removed'}. ${whyFailed(error)}`,
        ),
      );
  }

  function toggleTyped(tag: Tag) {
    setTag(tag, !has(tag));
    setFilter('');
  }

  function create() {
    if (createTag.isPending) return;
    onProblem('');
    createTag.mutate(name, {
      onSuccess: tag => {
        setFilter('');
        inputRef.current?.focus();
        setTag(tag, true);
      },
      onError: error => onProblem(whyTagFailed(error, name)),
    });
  }

  function onInputKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      if (match) toggleTyped(match);
      else if (canCreate) create();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      entries().at(0)?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      entries().at(-1)?.focus();
    }
  }

  function onEntryKeyDown(event: KeyboardEvent<HTMLElement>, tag?: Tag) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const all = entries();
    const at = all.indexOf(event.currentTarget);
    const key = event.key.toLowerCase();
    if (key === 'arrowdown' || key === 'j') all.at(at + 1)?.focus();
    else if (key === 'arrowup' || key === 'k') {
      (at === 0 ? inputRef.current : all.at(at - 1))?.focus();
    } else if (key === '/') inputRef.current?.focus();
    else if (tag && key === 'enter' && !event.repeat) setTag(tag, !has(tag));
    else if (tag && key === 'e') onEdit(tag);
    else if (tag && key === 'x') onDelete(tag);
    else return;
    event.preventDefault();
  }

  function entries() {
    return [
      ...(listRef.current?.querySelectorAll<HTMLElement>('[data-entry]') ?? []),
    ];
  }

  return (
    <ModalDialog label={`Tags for ${shownTitle(document)}`} onClose={onClose}>
      <div className="flex items-baseline justify-between gap-4 px-3 py-2">
        <h2 className="text-[16px] font-semibold wrap-anywhere">
          Tags for {shownTitle(document)}
        </h2>
        <button
          type="button"
          className="cursor-pointer text-muted hover:text-base-content"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      <input
        ref={inputRef}
        type="text"
        aria-label="Find or create a tag"
        placeholder="Find or create a tag"
        autoComplete="off"
        spellCheck={false}
        className="w-full px-3 py-2.5 text-[16px] outline-none placeholder:text-muted"
        value={filter}
        onChange={event => setFilter(event.target.value)}
        onKeyDown={onInputKeyDown}
      />
      <ul
        ref={listRef}
        aria-label="Tags"
        className="max-h-[44dvh] overflow-y-auto"
      >
        {found.map(tag => (
          <li
            key={tag.id}
            className={`flex items-center focus-within:bg-wash hover:bg-wash ${tag === match ? 'bg-wash' : ''}`}
          >
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2">
              <input
                type="checkbox"
                data-entry=""
                data-start={tag.id === startAt?.id ? '' : undefined}
                tabIndex={tag === tabStop ? 0 : -1}
                className="size-4 flex-none accent-primary"
                checked={has(tag)}
                onChange={event => setTag(tag, event.target.checked)}
                onFocus={() => setReached(tag.id)}
                onKeyDown={event => onEntryKeyDown(event, tag)}
              />
              <span
                className="wrap-anywhere"
                style={{color: tagColor(tag.color)}}
              >
                {tag.name}
              </span>
            </label>
            <button
              type="button"
              aria-label={`Edit ${tag.name}`}
              tabIndex={tag === tabStop ? 0 : -1}
              className="cursor-pointer px-3 py-2 text-muted hover:text-base-content focus-visible:-outline-offset-2"
              onClick={() => onEdit(tag)}
            >
              Edit
            </button>
          </li>
        ))}
        {canCreate && (
          <li>
            <button
              type="button"
              data-entry=""
              className={`w-full cursor-pointer px-3 py-2 text-left wrap-anywhere hover:bg-wash focus-visible:-outline-offset-2 ${match ? '' : 'bg-wash'}`}
              onClick={create}
              onKeyDown={event => onEntryKeyDown(event)}
            >
              Create “{name}”
            </button>
          </li>
        )}
      </ul>
      <div className="px-3 py-2 text-muted">
        {tags ? (
          <p className="narrow:hidden">
            {tags.length === 0
              ? 'No tags yet. Type a name and press Enter.'
              : 'Enter adds or removes. Down goes to the list, where E edits and X deletes.'}
          </p>
        ) : error ? (
          <LoadProblem
            what="Your tags did not load."
            error={error}
            onRetry={() => void refetch()}
          />
        ) : (
          <p>Loading your tags</p>
        )}
        {problem && (
          <p role="alert" className="mt-2 text-error">
            {problem}
          </p>
        )}
      </div>
    </ModalDialog>
  );
}
