/** An address field that must be filled in. */
export type AddressField = "name" | "line1" | "city" | "state" | "zip";

/** One reason a letter could not be rendered as written. Switch on `code` to handle a specific case. */
export type LetterProblem =
  | { readonly code: "letter_count"; readonly count: number }
  | {
      readonly code: "address_incomplete";
      readonly address: "from" | "to";
      readonly missing: readonly AddressField[];
    }
  | {
      readonly code: "address_too_long";
      readonly address: "from" | "to";
      readonly lines: readonly string[];
    }
  | { readonly code: "letterhead_empty" }
  | { readonly code: "unknown_class"; readonly className: string }
  | { readonly code: "unsupported_css"; readonly property: string; readonly value: string }
  | { readonly code: "unknown_font"; readonly family: string }
  | { readonly code: "missing_characters"; readonly characters: readonly string[] }
  | { readonly code: "font_not_loaded"; readonly family: string; readonly reason: string }
  | { readonly code: "image_not_loaded"; readonly src: string; readonly reason: string }
  | { readonly code: "too_many_pages"; readonly pages: number; readonly maxPages: number };

const codepoint = (character: string) =>
  `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`;

const describe = (problem: LetterProblem): string => {
  switch (problem.code) {
    case "letter_count":
      return problem.count === 0
        ? "There is no <Letter>. Wrap the content in one."
        : `There are ${problem.count} <Letter> elements. Render each letter on its own.`;
    case "address_incomplete":
      return `The \`${problem.address}\` address has no ${problem.missing.join(", ")}. Pass the whole address to render().`;
    case "address_too_long":
      return `The \`${problem.address}\` address does not fit in the envelope window. Shorten ${problem.lines.map((line) => `"${line}"`).join(" and ")}, or move part of it to another line.`;
    case "letterhead_empty":
      return "<Letterhead> has nothing to print. Give it children, or pass `from` to render().";
    case "unknown_class":
      return `"${problem.className}" is not a Tailwind class or a class in a <style> tag. Check its spelling.`;
    case "unsupported_css":
      return `The CSS "${problem.property}: ${problem.value}" cannot be printed. Check its spelling or use another property.`;
    case "unknown_font":
      return `No <Font> provides the family "${problem.family}". Add one, or correct the name.`;
    case "missing_characters":
      return `No font can draw ${problem.characters.map((character) => `${character} (${codepoint(character)})`).join(", ")}. Add a <Font> that covers them and name it in fontFamily.`;
    case "font_not_loaded":
      return `The font "${problem.family}" did not load: ${problem.reason}`;
    case "image_not_loaded":
      return `The image ${problem.src} did not load: ${problem.reason}`;
    case "too_many_pages":
      return `The letter is ${problem.pages} pages, and maxPages is ${problem.maxPages}. Shorten it or raise maxPages.`;
  }
};

/** Thrown by `render()` when a letter would print differently from how it was written. No PDF is returned. */
export class LetterError extends Error {
  override readonly name = "LetterError";

  /** Every problem found, so they can be fixed together. */
  readonly problems: readonly LetterProblem[];

  constructor(problems: readonly LetterProblem[]) {
    super(
      `The letter was not rendered.\n${problems.map((problem) => `- ${describe(problem)}`).join("\n")}`,
    );
    this.problems = problems;
  }
}
