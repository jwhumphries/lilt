import type {ReactNode} from 'react';
import {useMe} from '../../api/me';
import {isMac} from '../../editor/keys';
import {usePageNavigate} from '../../hooks/usePageNavigate';
import {BottomBar} from '../BottomBar';

interface AccountPageProps {
  title: string;
  children: ReactNode;
}

const write = {id: '/', label: 'Write'};
const documents = {id: '/documents', label: 'Documents'};
const settings = {id: '/settings', label: 'Settings'};

export function AccountPage({title, children}: AccountPageProps) {
  const {data: user} = useMe();
  const navigate = usePageNavigate();
  const items = user ? [documents, settings] : [];

  return (
    <>
      <div className="page">
        <section className="mx-auto w-[min(760px,100%)]">
          <h1 className="mb-[4vh] text-[30px] leading-tight font-semibold">
            {title}
          </h1>
          {children}
        </section>
      </div>
      <div className={isMac() ? 'contents [--bar-width:1340px]' : 'contents'}>
        <BottomBar
          mode={title}
          toggles={[]}
          actions={items.filter(({label}) => label !== title)}
          pinned={[write]}
          zen={false}
          onPress={navigate}
        />
      </div>
    </>
  );
}
