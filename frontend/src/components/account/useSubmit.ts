import {useEffect, useRef, useState} from 'react';
import type {SubmitEvent} from 'react';
import {whyNot} from './problems';
import type {Problem} from './problems';

interface SubmitOptions {
  /** What is wrong before anything is sent. */
  check?: () => Problem | null;
  send: () => Promise<unknown>;
  /** Null when a failure needs no words. */
  explain?: (error: unknown) => Problem | null;
}

/** Sends a form once at a time and puts the focus on what is wrong. */
export function useSubmit({
  check,
  send,
  explain = error => ({text: whyNot(error)}),
}: SubmitOptions) {
  const formRef = useRef<HTMLFormElement>(null);
  // State is too late for a second press in the same moment.
  const sendingRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    if (!problem?.field) return;
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [problem]);

  async function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (sendingRef.current) return;
    const found = check?.() ?? null;
    setDone(false);
    setProblem(found);
    if (found) return;

    sendingRef.current = true;
    setBusy(true);
    try {
      await send();
      setDone(true);
    } catch (error) {
      setProblem(explain(error));
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  }

  function onChange() {
    setProblem(null);
    setDone(false);
  }

  return {
    busy,
    done,
    problem,
    form: {ref: formRef, noValidate: true, onSubmit, onChange},
    /** What a field has to show when the problem is about it. */
    problemOf: (field: string) =>
      problem?.field === field ? problem.text : undefined,
  };
}
