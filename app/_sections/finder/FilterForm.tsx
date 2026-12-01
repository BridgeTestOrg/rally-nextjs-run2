"use client";

import Form from "next/form";
import { useEffect, useRef, type ChangeEvent } from "react";
import { Button } from "@/app/_components/Button";
import { content } from "@/lib/content";
import { parseFilters, type Filters } from "@/lib/filters";

type FilterFormProps = { filters: Filters };

type RadioName = "state" | "day" | "time";

const STATE_KEYS = ["all", "CO", "CA", "NJ"] as const;
const DAY_KEYS = ["today", "tomorrow", "sat"] as const;
const TIME_KEYS = ["any", "am", "pm", "eve"] as const;

/** A stable string for a filter selection, used to compare snapshots. */
function signature(filters: Filters): string {
  return [filters.state, filters.day, filters.time, filters.lights, filters.parking].join("|");
}

/** The selection the form's native controls currently hold. */
function domFilters(form: HTMLFormElement): Filters {
  const query = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") query.append(name, value);
  }
  return parseFilters(query);
}

function Segments<K extends string>({
  name,
  legend,
  keys,
  labels,
  selected,
}: {
  name: RadioName;
  legend: string;
  keys: readonly K[];
  labels: Record<K, string>;
  selected: K;
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-bold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-1 rounded-[12px] border border-line bg-paper p-1">
        {keys.map((key) => (
          <label
            key={key}
            className="relative flex min-h-[44px] min-w-0 flex-[1_0_auto] cursor-pointer items-center justify-center rounded-[8px] px-2 text-center text-sm font-semibold leading-tight text-ink hover:not-has-checked:bg-ground has-checked:bg-court has-checked:text-paper"
          >
            {/*
              Only the checked radio covers its segment: it is the group's tab
              stop, so it carries the 44px target and the 3px focus ring.
              Unchecked radios stay zero-size (arrow keys still reach them)
              and the label is their click target.
            */}
            <input
              type="radio"
              name={name}
              value={key}
              defaultChecked={key === selected}
              className="absolute top-0 left-0 m-0 size-0 cursor-pointer appearance-none border-0 bg-transparent p-0 checked:size-full checked:rounded-[8px] focus-visible:z-10"
            />
            <span className="min-w-0">{labels[key]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CheckRow({
  name,
  label,
  checked,
}: {
  name: "lights" | "parking";
  label: string;
  checked: boolean;
}) {
  return (
    <label className="relative flex min-h-[44px] cursor-pointer items-center gap-3 rounded-input border border-line bg-paper px-3 py-2 text-sm font-semibold text-ink hover:border-muted">
      {/* The native checkbox covers the whole row: 44px target and focus ring. */}
      <input
        type="checkbox"
        name={name}
        value="1"
        defaultChecked={checked}
        className="peer absolute -top-px -left-px m-0 h-[calc(100%+2px)] w-[calc(100%+2px)] cursor-pointer appearance-none rounded-input border-0 bg-transparent p-0"
      />
      <span
        aria-hidden="true"
        className="flex size-5 flex-none items-center justify-center rounded-[5px] border-2 border-muted bg-paper text-transparent peer-checked:border-court peer-checked:bg-court peer-checked:text-paper"
      >
        <svg viewBox="0 0 16 16" width="12" height="12" focusable="false">
          <path
            d="M3 8.5l3 3 7-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="min-w-0">{label}</span>
    </label>
  );
}

/**
 * The finder's filter form: a string-action `next/form` GET to `/`, so it
 * works as a native form with JavaScript off and as a replace navigation
 * (no scroll) with it on. Controls are uncontrolled; the URL is the only
 * filter state.
 */
export function FilterForm({ filters }: FilterFormProps) {
  const { finder } = content;
  const formRef = useRef<HTMLFormElement>(null);
  // The selection most recently submitted from this form and not yet
  // committed. While it is outstanding, an older committed snapshot must not
  // overwrite what the user has just chosen.
  const pendingRef = useRef<string | null>(null);

  useEffect(() => {
    // Back/Forward commits its own URL's filters; drop any outstanding submit.
    const onPopState = () => {
      pendingRef.current = null;
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const committed = signature(filters);
    if (pendingRef.current !== null) {
      if (pendingRef.current !== committed) return;
      pendingRef.current = null;
    }
    if (signature(domFilters(form)) === committed) return;
    // Write only mismatches: never focus, reset or resubmit.
    for (const input of Array.from(form.querySelectorAll("input"))) {
      let want: boolean | undefined;
      if (input.name === "state" || input.name === "day" || input.name === "time") {
        want = input.value === filters[input.name];
      } else if (input.name === "lights" || input.name === "parking") {
        want = filters[input.name];
      }
      if (want !== undefined && input.checked !== want) input.checked = want;
    }
  }, [filters]);

  const onChange = (event: ChangeEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    pendingRef.current = signature(domFilters(form));
    form.requestSubmit();
  };

  return (
    <Form
      ref={formRef}
      action="/"
      scroll={false}
      replace
      aria-label={finder.formLabel}
      onChange={onChange}
      className="flex min-w-0 flex-col gap-5 rounded-card border border-line bg-ground p-5 [@media(max-width:520px)]:p-4"
    >
      <Segments
        name="state"
        legend={finder.groups.state}
        keys={STATE_KEYS}
        labels={finder.states}
        selected={filters.state}
      />
      <Segments
        name="day"
        legend={finder.groups.day}
        keys={DAY_KEYS}
        labels={finder.days}
        selected={filters.day}
      />
      <Segments
        name="time"
        legend={finder.groups.time}
        keys={TIME_KEYS}
        labels={finder.times}
        selected={filters.time}
      />
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-sm font-bold text-ink">{finder.groups.mustHave}</legend>
        <CheckRow name="lights" label={finder.lights} checked={filters.lights} />
        <CheckRow name="parking" label={finder.parking} checked={filters.parking} />
      </fieldset>
      <noscript>
        <Button type="submit" variant="court" className="w-full">
          {finder.submitNoScript}
        </Button>
      </noscript>
    </Form>
  );
}
