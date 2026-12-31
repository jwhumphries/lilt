import type {ReactNode} from 'react';

interface MessagePageProps {
  title: string;
  children: ReactNode;
}

export function MessagePage({title, children}: MessagePageProps) {
  return (
    <div className="page">
      <section className="sheet">
        <h1 className="doc-title">{title}</h1>
        {children}
      </section>
    </div>
  );
}
