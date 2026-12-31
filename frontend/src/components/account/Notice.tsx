import {useEffect, useRef} from 'react';

interface NoticeProps {
  text: string;
  /** What the text is about, such as a list that something was removed from. */
  about: unknown;
}

/** Takes the focus when the button that led to it has gone from the page. */
export function Notice({text, about}: NoticeProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const lost = document.activeElement === document.body;
    if (lost && ref.current?.textContent) ref.current.focus();
  }, [about]);
  return (
    <p
      ref={ref}
      role="status"
      tabIndex={-1}
      className="wrap-anywhere outline-none empty:hidden"
    >
      {text}
    </p>
  );
}
