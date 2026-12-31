import {whyFailed} from './problems';

interface LoadProblemProps {
  what: string;
  error: unknown;
  onRetry: () => void;
}

export function LoadProblem({what, error, onRetry}: LoadProblemProps) {
  return (
    <p role="alert">
      {what} {whyFailed(error)}{' '}
      <button
        type="button"
        className="cursor-pointer underline underline-offset-4"
        onClick={onRetry}
      >
        Try again
      </button>
    </p>
  );
}
