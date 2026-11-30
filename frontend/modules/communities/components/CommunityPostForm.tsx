"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import type { CommunityPostFormState } from "../actions";
import {
  COMMUNITY_POST_CATEGORIES,
  EMPTY_COMMUNITY_POST_FORM,
  validateCommunityPostForm,
  type CommunityPostFieldErrors,
  type CommunityPostFormValues,
} from "../schema";
import { FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON } from "./styles";

type CommunityPostFormProps = {
  /** createCommunityPost bound to the community. */
  action: (state: CommunityPostFormState, formData: FormData) => Promise<CommunityPostFormState>;
  cancelHref: string;
};

/** The normal post fields: title, category and content. */
export function CommunityPostForm({ action, cancelHref }: CommunityPostFormProps) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [values, setValues] = useState<CommunityPostFormValues>(EMPTY_COMMUNITY_POST_FORM);
  const [clientErrors, setClientErrors] = useState<CommunityPostFieldErrors>({});

  const [returned, setReturned] = useState(state);
  if (returned !== state) {
    setReturned(state);
    if (state?.values) setValues(state.values);
    setClientErrors({});
  }

  const errors: CommunityPostFieldErrors = { ...state?.errors, ...clientErrors };

  function update(field: keyof CommunityPostFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (clientErrors[field]) setClientErrors((current) => ({ ...current, [field]: undefined }));
  }

  // Submitted through a transition rather than the form's native action:
  // React resets a form after its action runs, which would clear the
  // controlled selects while their state keeps the old value.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateCommunityPostForm(values);
    if (!result.success) {
      setClientErrors(result.errors);
      return;
    }
    setClientErrors({});
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  const error = (field: keyof CommunityPostFieldErrors) =>
    errors[field] ? (
      <p id={`${field}-error`} className="text-sm text-[var(--danger)]">
        {errors[field]}
      </p>
    ) : null;

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <label htmlFor="title" className={LABEL_CLASS}>
          Title <span aria-hidden="true" style={{ color: "#B42318" }}>*</span>
        </label>
        <input
          id="title"
          name="title"
          value={values.title}
          onChange={(event) => update("title", event.target.value)}
          maxLength={220}
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? "title-error" : undefined}
          className={FIELD_CLASS}
        />
        {error("title")}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="category" className={LABEL_CLASS}>
          Category <span aria-hidden="true" style={{ color: "#B42318" }}>*</span>
        </label>
        <select
          id="category"
          name="category"
          value={values.category}
          onChange={(event) => update("category", event.target.value)}
          aria-invalid={errors.category ? true : undefined}
          aria-describedby={errors.category ? "category-error" : undefined}
          className={FIELD_CLASS}
        >
          <option value="">Choose a category</option>
          {COMMUNITY_POST_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
        {error("category")}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="body" className={LABEL_CLASS}>
          Content <span aria-hidden="true" style={{ color: "#B42318" }}>*</span>
        </label>
        <textarea
          id="body"
          name="body"
          rows={8}
          value={values.body}
          onChange={(event) => update("body", event.target.value)}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={errors.body ? "body-error" : undefined}
          className={`${FIELD_CLASS} resize-y`}
        />
        {error("body")}
      </div>

      {state?.error ? (
        <p role="alert" className="rounded-md bg-[#fdecea] px-3 py-2 text-sm text-[var(--danger)]">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} aria-label={pending ? "Publishing…" : "Publish post"} title="Publish post" className={PRIMARY_BUTTON}>
          <Send size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <Link href={cancelHref} className="inline-flex min-h-[38px] items-center rounded-full bg-[#F6E9EA] px-4 text-sm font-bold text-[#2B1720]">
          Cancel
        </Link>
      </div>
    </form>
  );
}
