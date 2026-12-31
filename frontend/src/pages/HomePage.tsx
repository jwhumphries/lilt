import {useState} from 'react';
import {flushSync} from 'react-dom';
import {useNavigate} from 'react-router';
import {useMe} from '../api/me';
import {AppContext} from '../commands/app';
import {useAppNavigation} from '../hooks/useAppNavigation';
import {useStartPage} from '../hooks/useStartPage';
import {createDraftStore} from '../storage/draft';
import {lastOpened} from '../storage/lastOpened';
import {EditorPage} from './EditorPage';

/**
 * The browser draft. It is there at once, whoever is signed in, and gives way
 * to a document as soon as the server says that there is a user.
 */
export function HomePage() {
  const navigate = useNavigate();
  const me = useMe();
  const userId = me.data?.id ?? null;
  const [store] = useState(createDraftStore);
  const [app] = useState(() => new AppContext(store));
  useAppNavigation(app, userId !== null);

  const problem = useStartPage({
    userId,
    openLast: true,
    flush: () => store.saveNow(),
    onOpen: path => {
      const state = {place: app.editor.place};
      // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- the next key must land in the document, not in the draft it came from
      flushSync(() => void navigate(path, {replace: true, state}));
    },
  });
  const cutOff = me.isError && lastOpened() !== null;

  return (
    <EditorPage
      app={app}
      notice={problem ?? (cutOff ? unreachable : undefined)}
    />
  );
}

const unreachable =
  'Your documents cannot be reached. This is a draft in this browser.';
