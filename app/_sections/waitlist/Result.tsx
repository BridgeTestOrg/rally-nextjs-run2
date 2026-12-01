import { Badge } from "@/app/_components/Badge";
import { Button } from "@/app/_components/Button";
import { content, fill } from "@/lib/content";
import type { WaitlistState } from "@/lib/waitlist";

type ResultProps = {
  state: Extract<WaitlistState, { status: "joined" | "duplicate" }>;
};

/**
 * The success (comp 17) and already-on-the-list (comp 16) panels. Every value
 * is rendered as React text, so an email is always escaped.
 */
export function Result({ state }: ResultProps) {
  const { success, duplicate } = content.waitlist;
  const joined = state.status === "joined";

  return (
    <div className="flex flex-col items-start gap-3 [overflow-wrap:anywhere]">
      {joined ? (
        <Badge variant="success">{success.badge}</Badge>
      ) : (
        <Badge variant="duplicate">{duplicate.badge}</Badge>
      )}
      <h3 className="m-0 font-display text-[clamp(1.375rem,1.2rem+0.8vw,1.75rem)] font-extrabold leading-tight text-ink">
        {joined
          ? fill(success.title, { place: state.place, city: state.cityLabel })
          : duplicate.title}
      </h3>
      <p className="m-0 text-base leading-[1.55] text-muted">
        {joined
          ? fill(success.body, { email: state.email })
          : fill(duplicate.body, {
              email: state.email,
              city: state.cityLabel,
              date: state.date,
            })}
      </p>
      {joined ? (
        <Button variant="court" href="#courts" className="mt-2">
          {success.cta}
        </Button>
      ) : null}
    </div>
  );
}
