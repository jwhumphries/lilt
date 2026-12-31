interface SubmitButtonProps {
  label: string;
  busy: boolean;
}

/** Stays focusable while busy: a disabled button would drop the focus. */
export function SubmitButton({label, busy}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      aria-disabled={busy}
      className="btn btn-primary aria-disabled:cursor-default aria-disabled:opacity-60"
    >
      {label}
    </button>
  );
}
