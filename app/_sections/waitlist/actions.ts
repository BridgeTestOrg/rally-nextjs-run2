"use server";

import { now } from "@/lib/clock";
import { content } from "@/lib/content";
import {
  join,
  resultState,
  submittedValues,
  validate,
  type JoinResult,
  type WaitlistState,
} from "@/lib/waitlist";

/**
 * The waitlist server action (RNL-6), used through `useActionState` and as a
 * plain no-JavaScript form post.
 *
 * Validates the submission on its own (never trusting `prev`), and only then
 * reads the clock and opens SQLite. Sends no email. Logs a database failure
 * once with a generic message and the driver's error code only: never the
 * email, the form data or the error object.
 */
export async function joinWaitlist(
  prev: WaitlistState,
  formData: FormData,
): Promise<WaitlistState> {
  const checked = validate(formData);
  if (!checked.ok) {
    return { status: "error", fieldErrors: checked.fieldErrors, values: checked.values };
  }

  // Outside the database catch: a bad RALLY_NOW keeps Foundation's own error.
  const instant = now();

  let result: JoinResult;
  try {
    result = join(checked.value, instant);
  } catch (error) {
    const { code, errcode } = (error ?? {}) as { code?: unknown; errcode?: unknown };
    console.error(
      "waitlist join failed",
      typeof code === "string" ? code : "unknown",
      typeof errcode === "number" ? errcode : "",
    );
    return {
      status: "error",
      fieldErrors: {},
      values: submittedValues(formData),
      serverError: content.waitlist.errors.server,
    };
  }

  return resultState(result, checked.value.email);
}
