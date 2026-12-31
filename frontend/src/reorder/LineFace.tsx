export interface LineFaceProps {
  text: string;
  endFrom: number;
  endTo: number;
  letter: string | undefined;
  color: number | undefined;
}

export function LineFace({text, endFrom, endTo, letter, color}: LineFaceProps) {
  const style = color ? {color: `var(--rhyme-${color})`} : undefined;
  return (
    <span className="flex items-baseline px-[14px] py-[7px] leading-normal">
      <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">
        {text.slice(0, endFrom)}
        <span className={letter ? 'font-medium' : undefined} style={style}>
          {text.slice(endFrom, endTo)}
        </span>
        {text.slice(endTo)}
      </span>
      {letter && (
        <span
          className="ml-auto pl-[44px] text-[14px] font-bold narrow:pl-[14px]"
          style={style}
        >
          {letter}
        </span>
      )}
    </span>
  );
}
