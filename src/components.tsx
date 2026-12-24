import type { CSSProperties, ReactNode } from "react";
import { useLetter } from "./context.ts";
import { addressBand, inches, margin, page } from "./page.ts";

/** Props shared by the components that wrap printed content. */
export type BlockProps = {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
};

/** Props for `Letter`. */
export type LetterProps = BlockProps & {
  /** Paper size. US Letter is the only one so far. */
  readonly size?: "letter";
};

/** Props for `Font`. */
export type FontProps = {
  /** The name to use in `fontFamily`. */
  readonly family: string;
  /** The font file's bytes, or an `https:`, `file:` or `data:` URL. */
  readonly src: string | URL | Uint8Array;
  /** Leave out for a variable font. */
  readonly weight?: number;
  readonly style?: "normal" | "italic";
};

export const classes = (own: string, className: string | undefined) =>
  className === undefined ? own : `${own} ${className}`;

/**
 * A US Letter page that flows onto more sheets as needed. The `from` and `to` given to `render()`
 * print at the top of the first page, where they show through a window envelope, and your content
 * starts below them. With `addressSpace: false` they do not print, and your content starts at the top.
 */
export const Letter = ({ children, className, style }: LetterProps) => {
  const letter = useLetter("Letter");

  letter.letters += 1;
  letter.font = {
    className:
      className
        ?.split(/\s+/)
        .filter((name) => name.startsWith("font-"))
        .join(" ") ?? "",
    style: style?.fontFamily === undefined ? {} : { fontFamily: style.fontFamily },
  };

  return (
    <div className={classes("postal-letter", className)} style={style}>
      {letter.addressSpace ? (
        <div style={{ height: inches(addressBand.bottom - margin.top) }} />
      ) : null}
      {children}
    </div>
  );
};

/**
 * The sender's name or logo. It prints to the right of the addresses, or below them on certified
 * mail, where that space holds the tracking barcode. With `addressSpace: false` it prints wherever you
 * put it. Without children it prints the `from` name.
 */
export const Letterhead = ({ children, className, style }: BlockProps) => {
  const letter = useLetter("Letterhead");
  const content = children ?? letter.from;

  if (content === undefined || content === "") letter.emptyLetterhead = true;

  const position: CSSProperties =
    letter.certified || !letter.addressSpace
      ? { marginBottom: inches(0.25) }
      : {
          position: "absolute",
          top: 0,
          left: inches(addressBand.letterheadLeft - margin.left),
          width: inches(page.width - margin.right - addressBand.letterheadLeft),
        };

  return (
    <div className={classes("postal-letterhead", className)} style={{ ...position, ...style }}>
      {content}
    </div>
  );
};

/** Makes a font file available to `fontFamily` anywhere in the letter. Prints nothing itself. */
export const Font = (props: FontProps) => {
  useLetter("Font").fonts.push(props);

  return null;
};

/** Starts the content after it on a new page. */
export const PageBreak = () => <div style={{ breakAfter: "page" }} />;

/** Moves its content to the next page rather than splitting it. Content taller than a page still splits. */
export const KeepTogether = ({ children, className, style }: BlockProps) => (
  <div className={className} style={{ breakInside: "avoid", ...style }}>
    {children}
  </div>
);

/** Prints "Page 1 of 3" in the bottom margin of every page, in the font set on `Letter`. */
export const PageNumber = (props: Omit<BlockProps, "children">) => {
  useLetter("PageNumber").pageNumber = props;

  return null;
};
