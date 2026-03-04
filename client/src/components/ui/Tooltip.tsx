import {useState, type ReactNode} from 'react';

interface Props {
  content: string;
  children: ReactNode;
}

export function Tooltip({content, children}: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-text px-2 py-1 text-xs text-surface shadow-lg"
        >
          {content}
        </span>
      )}
    </span>
  );
}
