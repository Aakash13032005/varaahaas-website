"use client";
import { useActionState, startTransition } from "react";
import type { FormState } from "@/lib/crm/forms";

type Props = {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  buttonClass?: string;
  confirm?: string;
};

/** A form that shows the server's error or success message and blocks double submits. */
export function ActionForm({ action, submit, children, className, buttonClass = "btn btn-primary", confirm }: Props) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form
      className={className}
      // onSubmit (not the action prop) keeps what was typed when the server reports an error.
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {children}
      {state.error && <p role="alert" className="col-span-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state.ok && <p role="status" className="col-span-full rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{state.ok}</p>}
      <div className="col-span-full">
        <button className={buttonClass} disabled={pending}>{pending ? "Please wait…" : submit}</button>
      </div>
    </form>
  );
}
