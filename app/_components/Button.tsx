import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

export type ButtonVariant = "ball" | "ghost" | "court";

type CommonProps = {
  variant?: ButtonVariant;
  /** Shows a spinner, disables the control and sets `aria-busy`. */
  loading?: boolean;
  className?: string;
  /** Label text, supplied by the caller from `content`. */
  children: ReactNode;
};

type AnchorProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "className" | "children" | "href"
>;

type NativeProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className" | "children"
>;

export type ButtonProps = CommonProps &
  ((AnchorProps & { href: string }) | (NativeProps & { href?: undefined }));

function Spinner() {
  return <span className="btn-spinner" aria-hidden="true" />;
}

export function Button({
  variant = "ball",
  loading = false,
  className,
  children,
  ...rest
}: ButtonProps) {
  const classes = ["btn", `btn-${variant}`, className].filter(Boolean).join(" ");

  if (typeof rest.href === "string") {
    const { href, ...anchorProps } = rest as AnchorProps & { href: string };

    if (loading) {
      // A loading link is inert: no href and no forwarded activation props,
      // but it keeps link semantics and announces that it is busy.
      return (
        <span
          className={classes}
          role="link"
          aria-disabled="true"
          aria-busy="true"
        >
          <Spinner />
          {children}
        </span>
      );
    }

    return (
      <a {...anchorProps} className={classes} href={href}>
        {children}
      </a>
    );
  }

  const { type = "button", disabled, ...buttonProps } = rest as NativeProps;

  return (
    <button
      {...buttonProps}
      className={classes}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading ? "true" : undefined}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}
