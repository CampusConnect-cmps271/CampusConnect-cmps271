"use client";

import { useActionState, useId, useRef, useState, type ReactNode } from "react";
import { updateMyProfile, type ProfileFormState } from "../actions";
import {
  PROFILE_LIMITS,
  profileFormValues,
  readProfileForm,
  validateProfileForm,
  type ProfileFormValues,
} from "../schema";
import type { Profile } from "../types";
import { ProfileSummary } from "./ProfileSummary";
import styles from "../profile.module.css";

const INITIAL_STATE: ProfileFormState = { status: "idle" };

/** Whether any field differs from what was saved, ignoring stray spaces. */
function changed(current: ProfileFormValues, saved: ProfileFormValues): boolean {
  return (Object.keys(saved) as (keyof ProfileFormValues)[]).some(
    (key) => current[key].trim() !== saved[key].trim(),
  );
}

/**
 * The signed-in student's own profile: shown as the card, edited in place.
 * Same save flow as before: checked here, checked again by the server action.
 */
export function ProfileCard({ profile }: { profile: Profile }) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // useActionState cannot be reset, so Cancel remembers the result it closed
  // and the next edit starts clean instead of showing old errors.
  const [dismissed, setDismissed] = useState<ProfileFormState | null>(null);

  const [actionState, formAction, pending] = useActionState(
    async (
      previous: ProfileFormState,
      formData: FormData,
    ): Promise<ProfileFormState> => {
      // Same schema as the server: report mistakes without a round trip.
      const values = readProfileForm(formData);
      const checked = validateProfileForm(values);
      if (!checked.success) {
        return { status: "error", errors: checked.errors, values };
      }

      const result = await updateMyProfile(previous, formData);
      if (result.status === "saved") setIsEditing(false);
      return result;
    },
    INITIAL_STATE,
  );

  const saved = profileFormValues(profile);
  const state = actionState === dismissed ? INITIAL_STATE : actionState;
  const errors = state.status === "error" ? state.errors : undefined;
  const values = state.status === "error" ? state.values : saved;

  function startEditing() {
    setDismissed(actionState);
    setConfirmingDiscard(false);
    setIsEditing(true);
  }

  function closeEditing() {
    setDismissed(actionState);
    setConfirmingDiscard(false);
    setIsEditing(false);
  }

  function cancelEditing() {
    const form = formRef.current;
    if (form && changed(readProfileForm(new FormData(form)), saved)) {
      setConfirmingDiscard(true);
      return;
    }
    closeEditing();
  }

  if (!isEditing) {
    return (
      <ProfileSummary profile={profile} invite>
          <button type="button" onClick={startEditing} className={`${styles.primary} ${styles.btn}`}>
            Edit profile
          </button>
          <p role="status" className={styles.saved}>
            {state.status === "saved" ? "Profile saved." : ""}
          </p>
      </ProfileSummary>
    );
  }

  return (
    <section aria-labelledby="edit-profile-heading" className={styles.panel}>
      <h1 id="edit-profile-heading" className={styles.panelTitle}>
        Edit profile
      </h1>

      <form ref={formRef} action={formAction} noValidate style={{ display: "contents" }}>
        {state.status === "error" && state.message ? (
          <p role="alert" className={styles.banner}>
            {state.message}
          </p>
        ) : null}

        <EditField label="Full name" errors={errors?.fullName}>
          {(props) => (
            <input
              {...props}
              name="fullName"
              type="text"
              dir="auto"
              autoComplete="name"
              required
              defaultValue={values.fullName}
              placeholder="Your name"
              className={styles.field}
            />
          )}
        </EditField>

        <div className={styles.two}>
          <EditField label="Major" errors={errors?.major}>
            {(props) => (
              <input
                {...props}
                name="major"
                type="text"
                dir="auto"
                defaultValue={values.major}
                placeholder="e.g. Computer Science"
                className={styles.field}
              />
            )}
          </EditField>

          <EditField
            label="Graduation year"
            errors={errors?.graduationYear}
            hint={`A year from ${PROFILE_LIMITS.firstGraduationYear} to ${PROFILE_LIMITS.lastGraduationYear}.`}
          >
            {(props) => (
              <input
                {...props}
                name="graduationYear"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                defaultValue={values.graduationYear}
                placeholder="e.g. 2027"
                className={styles.field}
              />
            )}
          </EditField>
        </div>

        <EditField label="Bio" errors={errors?.bio} hint={`Up to ${PROFILE_LIMITS.bio} characters.`}>
          {(props) => (
            <textarea
              {...props}
              name="bio"
              dir="auto"
              defaultValue={values.bio}
              placeholder="A few lines about you"
              className={styles.field}
            />
          )}
        </EditField>

        <EditField
          label="Interests"
          errors={errors?.interests}
          hint={`Separate with commas, up to ${PROFILE_LIMITS.interests}.`}
        >
          {(props) => (
            <input
              {...props}
              name="interests"
              type="text"
              dir="auto"
              autoComplete="off"
              defaultValue={values.interests}
              placeholder="e.g. Robotics, Photography"
              className={styles.field}
            />
          )}
        </EditField>

        {confirmingDiscard ? (
          <div role="alertdialog" aria-labelledby="discard-heading" className={styles.confirm}>
            <p id="discard-heading">Discard your changes?</p>
            <div className={styles.confirmRow}>
              <button type="button" onClick={() => setConfirmingDiscard(false)} className={`${styles.secondary} ${styles.btn}`} autoFocus>
                Keep editing
              </button>
              <button type="button" onClick={closeEditing} className={`${styles.primary} ${styles.btn}`}>
                Discard changes
              </button>
            </div>
          </div>
        ) : null}

        <div className={styles.actions}>
          <button type="button" onClick={cancelEditing} disabled={pending} className={`${styles.secondary} ${styles.btn}`}>
            Cancel
          </button>
          <button type="submit" disabled={pending} className={`${styles.primary} ${styles.btn}`}>
            {pending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </section>
  );
}

type ControlProps = {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

/** A labelled control with its hint and inline error wired up for screen readers. */
function EditField({
  label,
  errors,
  hint,
  children,
}: {
  label: string;
  errors?: string[];
  hint?: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const error = errors?.[0];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div className={styles.label}>
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint ? (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className={styles.error}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
