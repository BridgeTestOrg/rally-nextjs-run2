"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/app/_components/Button";
import { content } from "@/lib/content";
import type { WaitlistState } from "@/lib/waitlist";
import { joinWaitlist } from "./actions";
import { Result } from "./Result";

const IDLE: WaitlistState = { status: "idle" };

const IDS = {
  email: "waitlist-email",
  emailError: "waitlist-email-error",
  city: "waitlist-city",
  cityError: "waitlist-city-error",
  levelError: "waitlist-level-error",
  serverError: "waitlist-server-error",
};

const fieldBase =
  "box-border block w-full min-h-12 rounded-input border bg-paper px-4 text-base text-ink";
const fieldBorder = (invalid: boolean) =>
  invalid ? "border-error" : "border-[#7a8b81]";
const errorText = "mt-2 mb-0 text-sm font-semibold leading-snug text-error";
const labelText = "mb-2 block text-[15px] font-semibold leading-snug text-ink";

/**
 * The waitlist form (comps 13–15) and its result panels (16–17).
 *
 * One native `<form>` bound to the server action through `useActionState`, so
 * it also posts with JavaScript off. The server is the only validator
 * (`noValidate`). The form subtree is keyed on a revision that advances with
 * each returned state, so React's reset of uncontrolled forms cannot wipe the
 * values restored from `state.values`. The status and result live regions sit
 * outside that keyed subtree and are present from the first render.
 */
export function WaitlistForm() {
  const [state, formAction, pending] = useActionState(joinWaitlist, IDLE, "/waitlist");
  const w = content.waitlist;

  // Advance the form key in the same render that receives a new state.
  const [seen, setSeen] = useState(state);
  const [revision, setRevision] = useState(0);
  if (seen !== state) {
    setSeen(state);
    setRevision((r) => r + 1);
  }

  // Blocks a second submit before `pending` has rendered.
  const submittingRef = useRef(false);
  useEffect(() => {
    if (!pending) submittingRef.current = false;
  }, [pending, state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (submittingRef.current) {
      event.preventDefault();
      return;
    }
    submittingRef.current = true;
  }

  const done = state.status === "joined" || state.status === "duplicate";
  const errors = state.status === "error" ? state.fieldErrors : {};
  const serverError = state.status === "error" ? state.serverError : undefined;
  const values =
    state.status === "error"
      ? state.values
      : { email: "", city: "highlands-ranch", level: "new" };
  const knownCity = Object.hasOwn(w.cities, values.city);

  let announcement = "";
  if (pending) {
    announcement = w.submitting;
  } else if (state.status === "error") {
    announcement = [errors.email, errors.city, errors.level, serverError]
      .filter(Boolean)
      .join(" ");
  }

  return (
    <div className="box-border min-w-0 rounded-card bg-paper p-7 text-ink [@media(max-width:520px)]:p-5">
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div aria-live="polite">{done ? <Result state={state} /> : null}</div>

      {done ? null : (
        <form key={revision} action={formAction} noValidate onSubmit={onSubmit}>
          <div className="flex flex-col gap-5">
            <div>
              <label htmlFor={IDS.email} className={labelText}>
                {w.fields.email}
              </label>
              <input
                id={IDS.email}
                type="email"
                name="email"
                autoComplete="email"
                placeholder={w.fields.emailPlaceholder}
                defaultValue={values.email}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? IDS.emailError : undefined}
                className={`${fieldBase} ${fieldBorder(!!errors.email)} placeholder:text-[#6b7b72]`}
              />
              {errors.email ? (
                <p id={IDS.emailError} className={errorText}>
                  {errors.email}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor={IDS.city} className={labelText}>
                {w.fields.city}
              </label>
              <select
                id={IDS.city}
                name="city"
                defaultValue={knownCity ? values.city : ""}
                aria-invalid={errors.city ? true : undefined}
                aria-describedby={errors.city ? IDS.cityError : undefined}
                className={`${fieldBase} ${fieldBorder(!!errors.city)}`}
              >
                {knownCity ? null : (
                  <option value="" disabled>
                    {w.errors.city}
                  </option>
                )}
                {Object.entries(w.cities).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              {errors.city ? (
                <p id={IDS.cityError} className={errorText}>
                  {errors.city}
                </p>
              ) : null}
            </div>

            <fieldset
              className="m-0 min-w-0 border-0 p-0"
              aria-describedby={errors.level ? IDS.levelError : undefined}
            >
              <legend className={`${labelText} p-0`}>{w.fields.level}</legend>
              <div
                className={`flex gap-1 rounded-input border bg-paper p-[3px] ${fieldBorder(!!errors.level)}`}
              >
                {Object.entries(w.levels).map(([value, label]) => (
                  <label
                    key={value}
                    className="relative flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-semibold leading-tight text-ink has-[:checked]:bg-court has-[:checked]:text-paper"
                  >
                    {/*
                      The native radio is the segment's hit area while it is the
                      group's tab stop (checked, or the first when none is), so
                      its focus ring outlines the whole segment. The others
                      collapse to zero size and are reached with the arrow keys
                      or by clicking their label.
                    */}
                    <input
                      type="radio"
                      name="level"
                      value={value}
                      defaultChecked={values.level === value}
                      aria-describedby={errors.level ? IDS.levelError : undefined}
                      className="absolute top-0 left-0 m-0 size-0 cursor-pointer appearance-none rounded-lg bg-transparent checked:size-full [fieldset:not(:has(:checked))_label:first-child_&]:size-full"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              {errors.level ? (
                <p id={IDS.levelError} className={errorText}>
                  {errors.level}
                </p>
              ) : null}
            </fieldset>

            {serverError ? (
              <p id={IDS.serverError} className={`${errorText} mt-0`}>
                {serverError}
              </p>
            ) : null}

            <div>
              <Button type="submit" variant="court" loading={pending}>
                {pending ? w.submitting : w.submit}
              </Button>
              <p className="mt-4 mb-0 text-[13px] leading-normal text-muted">{w.fine}</p>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
