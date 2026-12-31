import {useEffect, useEffectEvent, useRef, useState} from 'react';
import type {KeyboardEvent as ReactKeyboardEvent} from 'react';
import {
  useCreateDocument,
  useDeleteDocument,
  useDocuments,
  useDuplicateDocument,
} from '../../api/documentList';
import type {DocumentSummary} from '../../api/types';
import {isMac} from '../../editor/keys';
import {useNow} from '../../hooks/useNow';
import {usePageNavigate} from '../../hooks/usePageNavigate';
import {BottomBar} from '../BottomBar';
import {ConfirmDialog} from './ConfirmDialog';
import {DocumentRow} from './DocumentRow';
import {filterDocuments, shownTitle} from './documentText';
import {lastDocument, rememberDocument} from './lastDocument';
import {LoadProblem} from './LoadProblem';
import {whyFailed} from './problems';
import {TagEditor} from './TagEditor';

interface OpenDialog {
  name: 'tags' | 'delete';
  id: number;
}

const newItem = {id: 'new', label: 'New', keyHint: 'N'};
const filterItem = {id: 'filter', label: 'Filter', keyHint: '/'};
const documentItems = [
  {id: 'tags', label: 'Tags', keyHint: 'T'},
  {id: 'duplicate', label: 'Duplicate', keyHint: 'D'},
  {id: 'delete', label: 'Delete', keyHint: 'X'},
];
const pageItems = [
  {id: 'settings', label: 'Settings', keyHint: 'S'},
  {id: 'write', label: 'Write', keyHint: 'W'},
];
const actionKeys: Record<string, string> = {
  s: 'settings',
  w: 'write',
  n: 'new',
  '/': 'filter',
  t: 'tags',
  d: 'duplicate',
  x: 'delete',
};
const steps: Record<string, number> = {
  j: 1,
  arrowdown: 1,
  k: -1,
  arrowup: -1,
};

export function Documents() {
  const {data: documents, error, refetch} = useDocuments();
  const createDocument = useCreateDocument();
  const duplicateDocument = useDuplicateDocument();
  const deleteDocument = useDeleteDocument();
  const navigate = usePageNavigate();
  const now = useNow();
  const [clientKey] = useState(() => crypto.randomUUID());
  const [filter, setFilter] = useState('');
  const [selection, setSelection] = useState(() => ({
    id: lastDocument(),
    index: 0,
  }));
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [notice, setNotice] = useState('');
  const filterRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const found = filterDocuments(documents ?? [], filter);
  const kept = found.findIndex(({id}) => id === selection.id);
  // When the selected one goes, the one that takes its place is next.
  const index = kept < 0 ? Math.min(selection.index, found.length - 1) : kept;
  const selected = found[index];
  const inDialog = documents?.find(({id}) => id === dialog?.id);
  const dialogOpen = inDialog !== undefined;

  useEffect(() => {
    const row = listRef.current?.querySelector('[data-selected]');
    if (dialogOpen || !row) return;
    row.scrollIntoView({block: 'nearest'});
    const active = document.activeElement;
    const free = active === document.body || listRef.current?.contains(active);
    if (free && !row.contains(active)) row.querySelector('a')?.focus();
  }, [selected?.id, index, dialogOpen]);

  function select(id: number, index: number) {
    setSelection({id, index});
    rememberDocument(id);
  }

  function step(by: number) {
    const to = Math.max(0, Math.min(index + by, found.length - 1));
    const document = found[to];
    if (document) select(document.id, to);
  }

  function open({id}: {id: number}) {
    rememberDocument(id);
    navigate(`/documents/${id}`);
  }

  function enterFilter() {
    filterRef.current?.focus();
    filterRef.current?.select();
  }

  function leaveFilter() {
    filterRef.current?.blur();
    listRef.current?.querySelector<HTMLElement>('[data-selected] a')?.focus();
  }

  function run(action: string, document = selected) {
    setNotice('');
    if (action === 'new') create();
    else if (action === 'filter') enterFilter();
    else if (action === 'settings') navigate('/settings');
    else if (action === 'write') navigate('/');
    else if (!document) return;
    else if (action === 'duplicate') duplicate(document);
    else if (action === 'tags' || action === 'delete') {
      setDialog({name: action, id: document.id});
    }
  }

  function create() {
    if (createDocument.isPending || createDocument.isSuccess) return;
    createDocument.mutate(clientKey, {
      onSuccess: open,
      onError: error =>
        setNotice(`There is no new document. ${whyFailed(error)}`),
    });
  }

  function duplicate(document: DocumentSummary) {
    if (duplicateDocument.isPending) return;
    duplicateDocument.mutate(document.id, {
      onSuccess: copy => select(copy.id, 0),
      onError: error =>
        setNotice(
          `“${shownTitle(document)}” was not duplicated. ${whyFailed(error)}`,
        ),
    });
  }

  function remove(document: DocumentSummary) {
    setDialog(null);
    select(document.id, index);
    deleteDocument
      .mutateAsync(document)
      .catch((error: unknown) =>
        setNotice(
          `“${shownTitle(document)}” was not deleted. ${whyFailed(error)}`,
        ),
      );
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const {target} = event;
    if (event.defaultPrevented || event.isComposing || dialogOpen) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    // Some keyboards need Shift for the slash.
    if (event.shiftKey && event.key !== '/') return;
    if (!(target instanceof Element) || target.closest('input')) return;

    const key = event.key.toLowerCase();
    const by = steps[key];
    const action = actionKeys[key];
    if (by) step(by);
    else if (action) {
      if (!event.repeat) run(action);
    } else if (key === 'escape' && filter) setFilter('');
    else if (key === 'enter' && selected && !target.closest('a, button')) {
      open(selected);
    } else return;
    event.preventDefault();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  function onFilterKeyDown(event: ReactKeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const by = {ArrowDown: 1, ArrowUp: -1}[event.key];
    if (by) step(by);
    else if (event.key === 'Enter' && selected) open(selected);
    else if (event.key === 'Escape') leaveFilter();
    else return;
    event.preventDefault();
  }

  const items = documents?.length
    ? [filterItem, ...(selected ? documentItems : []), ...pageItems]
    : pageItems;

  return (
    <>
      <div className="page">
        <section className="mx-auto w-[min(760px,100%)]">
          <div className="mb-[4vh] flex items-baseline justify-between gap-5">
            <h1 className="text-[30px] leading-tight font-semibold">
              Documents
            </h1>
            {documents && documents.length > 0 && (
              <input
                ref={filterRef}
                type="text"
                aria-label="Filter by title or tag"
                placeholder="Filter"
                autoComplete="off"
                spellCheck={false}
                className="w-[220px] min-w-0 border-b-2 border-base-300 px-1 py-1.5 text-[16px] outline-none placeholder:text-muted focus:border-base-content"
                value={filter}
                onChange={event => {
                  setFilter(event.target.value);
                  setSelection(({id}) => ({id, index: 0}));
                }}
                onKeyDown={onFilterKeyDown}
              />
            )}
          </div>
          {error && (
            <div className="mb-4 px-3.5">
              <LoadProblem
                what={
                  documents
                    ? 'This list may be out of date.'
                    : 'Your documents did not load.'
                }
                error={error}
                onRetry={() => void refetch()}
              />
            </div>
          )}
          {!documents && !error && (
            <p role="status" className="appear-late px-3.5 text-muted">
              Loading your documents
            </p>
          )}
          {documents?.length === 0 && (
            <p className="px-3.5 text-muted">
              No documents yet. Press N to start one.
            </p>
          )}
          {documents && documents.length > 0 && found.length === 0 && (
            <p role="status" className="px-3.5 text-muted">
              No document matches that.{' '}
              <button
                type="button"
                className="cursor-pointer underline underline-offset-4"
                onClick={() => setFilter('')}
              >
                Clear the filter
              </button>
            </p>
          )}
          <ul ref={listRef} aria-label="Documents">
            {found.map((document, at) => (
              <DocumentRow
                key={document.id}
                document={document}
                selected={document === selected}
                now={now}
                menu={documentItems.map(({id, label, keyHint}) => ({
                  label,
                  keyHint,
                  run: () => run(id, document),
                }))}
                onSelect={() => select(document.id, at)}
              />
            ))}
          </ul>
        </section>
      </div>
      <div className={isMac() ? 'contents [--bar-width:1340px]' : 'contents'}>
        <BottomBar
          mode="Documents"
          toggles={[]}
          actions={items}
          pinned={[newItem]}
          hint={selected ? 'Up/down or j/k picks. Enter opens.' : undefined}
          status={dialogOpen ? '' : notice}
          zen={false}
          onPress={run}
        />
      </div>
      {inDialog && dialog?.name === 'delete' && (
        <ConfirmDialog
          title={`Delete “${shownTitle(inDialog)}”?`}
          cancel="Keep it"
          confirm="Delete"
          onClose={() => setDialog(null)}
          onConfirm={() => remove(inDialog)}
        >
          This erases its lyrics and scratchpad. You cannot undo it.
        </ConfirmDialog>
      )}
      {inDialog && dialog?.name === 'tags' && (
        <TagEditor
          document={inDialog}
          documents={documents ?? []}
          problem={notice}
          onProblem={setNotice}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
