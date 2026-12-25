import type { CSSProperties, ReactNode } from "react";
import type { AddressField } from "./errors.ts";
import { inches } from "./page.ts";

/** A US address. The field names match Standard Letter Company's API. */
export type Address = {
  readonly name: string;
  readonly company?: string | undefined;
  readonly line1: string;
  readonly line2?: string | undefined;
  readonly city: string;
  /** Two letters, such as `TX`. */
  readonly state: string;
  readonly zip: string;
};

type Place = {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
};

type Size = { readonly width: number; readonly height: number };

const requiredFields = ["name", "line1", "city", "state", "zip"] as const;

const sizes = [10, 9, 8] as const;

const smallestSize = 8;

const tidy = (value: string | undefined) => (value ?? "").trim().replaceAll(/\s+/g, " ");

export const missingFields = (address: Partial<Address> = {}): readonly AddressField[] =>
  requiredFields.filter((field) => tidy(address[field]) === "");

export const addressLines = ({ name, company, line1, line2, city, state, zip }: Partial<Address>) =>
  [name, company, line1, line2, `${tidy(city)}, ${tidy(state)} ${tidy(zip)}`]
    .map(tidy)
    .filter((line) => line !== "");

export const isolated: CSSProperties = { all: "initial", display: "block" };

const block = (lines: readonly string[], size: number, { top, left }: Place) => (
  <div
    style={{
      ...isolated,
      position: "absolute",
      top: inches(top),
      left: inches(left),
      fontFamily: "Geist",
      fontSize: `${size}pt`,
      lineHeight: 1.2,
      whiteSpace: "pre",
    }}
  >
    {lines.join("\n")}
  </div>
);

export const fitAddress = async (
  lines: readonly string[],
  place: Place,
  measure: (content: ReactNode) => Promise<Size>,
): Promise<{ readonly content: ReactNode } | { readonly tooLong: readonly string[] }> => {
  const fits = async (content: ReactNode) => {
    const { width, height } = await measure(content);

    return width <= place.width * 96 && height <= place.height * 96;
  };

  for (const size of sizes) {
    const content = block(lines, size, place);

    if (await fits(content)) return { content };
  }

  const tooLong: string[] = [];

  for (const line of lines) {
    if (!(await fits(block([line], smallestSize, place)))) tooLong.push(line);
  }

  return { tooLong };
};
