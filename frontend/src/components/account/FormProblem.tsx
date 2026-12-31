import type {Problem} from './problems';

/** A problem that is not about one field. */
export function FormProblem({problem}: {problem: Problem | null}) {
  if (!problem || problem.field) return null;
  return (
    <p role="alert" className="text-error">
      {problem.text}
    </p>
  );
}
