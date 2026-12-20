"use client";

import { useActionState } from "react";
import { respondAction, type FormState } from "../actions";

export function RespondForm({ reference }: { reference: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(respondAction, {});
  return (
    <form action={action}>
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      <input type="hidden" name="ref" value={reference} />
      <label htmlFor="message">Your answer</label>
      <textarea id="message" name="message" required minLength={5} maxLength={20000} />
      <p>
        <button type="submit" disabled={pending}>
          Send answer
        </button>
      </p>
    </form>
  );
}
