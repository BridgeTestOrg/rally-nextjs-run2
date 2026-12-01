type SectionHeadingProps = {
  eyebrow: string;
  heading: string;
  /** id of the `h2`, referenced by the enclosing section's `aria-labelledby`. */
  id: string;
  tone?: "light" | "dark";
};

export function SectionHeading({
  eyebrow,
  heading,
  id,
  tone = "light",
}: SectionHeadingProps) {
  const dark = tone === "dark";
  return (
    <div>
      <p className={dark ? "eyebrow eyebrow-dark" : "eyebrow"}>{eyebrow}</p>
      <h2
        id={id}
        className={dark ? "section-heading section-heading-dark" : "section-heading"}
      >
        {heading}
      </h2>
    </div>
  );
}
