import { describe, expect, it } from "vite-plus/test";
import {
  Font,
  KeepTogether,
  Letter,
  LetterError,
  Letterhead,
  PageBreak,
  PageNumber,
  render,
} from "@standardletter/react";
import type { ReactNode } from "react";
import { hasInk, readPdf } from "./read-pdf.ts";

const from = {
  name: "Juniper Water Co.",
  line1: "12 Example Road",
  city: "Springfield",
  state: "TX",
  zip: "00000",
};
const to = {
  name: "Rosa Example",
  line1: "400 Sample Street",
  city: "Springfield",
  state: "TX",
  zip: "00000",
};
const addresses = { from, to };
const fiveLines = {
  name: "Quincy Gregory",
  company: "Quality Paging Company",
  line1: "99 Quay Highway",
  line2: "Pragg Building, Suite q",
  city: "Gypsy",
  state: "TX",
  zip: "00000-0000",
};

const find = async (pdf: Uint8Array, text: string) => {
  const match = (await readPdf(pdf)).find((item) => item.text.includes(text));

  if (match === undefined) throw new Error(`"${text}" was not printed`);

  return match;
};

const printedLines = async (pdf: Uint8Array, [top, bottom]: readonly [number, number]) =>
  (await readPdf(pdf)).filter(
    ({ page, left, baseline }) => page === 1 && left < 4 && baseline > top && baseline < bottom,
  );

const returnWindow = [0.25, 1.04] as const;
const recipientWindow = [2.05, 2.9] as const;

const problemsOf = async (
  element: ReactNode,
  options: Parameters<typeof render>[1] = addresses,
) => {
  try {
    await render(element, options);
  } catch (error) {
    if (error instanceof LetterError) return error.problems;

    throw error;
  }

  throw new Error("The letter rendered");
};

const paragraphs = (count: number) =>
  Array.from({ length: count }, (_, index) => <p key={index}>Paragraph {index}.</p>);

describe("addresses", () => {
  it("prints both addresses in the envelope windows, clear of the letterhead and the body", async () => {
    const { pdf } = await render(
      <Letter>
        <Letterhead />
        <p>Body</p>
      </Letter>,
      addresses,
    );
    const texts = (lines: Awaited<ReturnType<typeof printedLines>>) =>
      lines.map(({ text }) => text);

    expect(texts(await printedLines(pdf, returnWindow))).toEqual([
      "Juniper Water Co.",
      "12 Example Road",
      "Springfield, TX 00000",
    ]);
    expect(texts(await printedLines(pdf, recipientWindow))).toEqual([
      "Rosa Example",
      "400 Sample Street",
      "Springfield, TX 00000",
    ]);

    const letterhead = (await readPdf(pdf)).find(({ left }) => left > 4);
    const body = await find(pdf, "Body");

    expect(letterhead?.text).toBe("Juniper Water Co.");
    expect(letterhead?.left).toBeCloseTo(4.875, 2);
    expect(body.left).toBeCloseTo(0.875, 2);
    expect(body.baseline).toBeGreaterThan(3.25);
  });

  it("keeps every mark of the longest addresses inside the windows, over any letter style", async () => {
    const css = `* { text-transform: uppercase }
      div { padding: 20px; margin: 9px; letter-spacing: 3px; font-size: 30px }`;
    const { pdf } = await render(
      <Letter className="bg-gray-200 font-bold">
        <style>{css}</style>
        <p>Body</p>
      </Letter>,
      { from: fiveLines, to: fiveLines },
    );

    for (const window of [returnWindow, recipientWindow]) {
      const lines = await printedLines(pdf, window);

      expect(lines.map(({ text }) => text)).toEqual([
        "Quincy Gregory",
        "Quality Paging Company",
        "99 Quay Highway",
        "Pragg Building, Suite q",
        "Gypsy, TX 00000-0000",
      ]);

      for (const { left, right, baseline } of lines) {
        expect(await hasInk(pdf, 1, [left, baseline - 0.1, left + 0.1, baseline])).toBe(true);
        expect(await hasInk(pdf, 1, [right - 0.1, baseline - 0.1, right, baseline])).toBe(true);
      }
    }

    expect(await hasInk(pdf, 1, [0, 0, 8.5, 0.25])).toBe(false);
    expect(await hasInk(pdf, 1, [0, 1.04, 8.5, 2.05])).toBe(false);
    expect(await hasInk(pdf, 1, [0, 2.9, 8.5, 3.25])).toBe(false);
    expect(await hasInk(pdf, 1, [0, 0, 0.9, 3.25])).toBe(false);
    expect(await hasInk(pdf, 1, [3.5, 0, 8.5, 3.25])).toBe(false);
  });

  it("shrinks a long line to fit, and rejects one that is still too long", async () => {
    const letter = <Letter>Body</Letter>;
    const printed = await render(letter, {
      from,
      to: { ...to, name: "Wilhelmina Montgomery-Wells, Trustee" },
    });
    const name = await find(printed.pdf, "Wilhelmina");

    expect(name.size).toBeLessThan(10);
    expect(name.size).toBeGreaterThanOrEqual(8);
    expect(name.right).toBeLessThanOrEqual(3.5);

    const company = "The Wilhelmina Montgomery-Wells Family Revocable Trust";

    expect(await problemsOf(letter, { from, to: { ...to, company } })).toEqual([
      { code: "address_too_long", address: "to", lines: [company] },
    ]);
  });

  it("prints addresses only on page one", async () => {
    const { pdf } = await render(
      <Letter>
        <PageBreak />
        <p>Two</p>
        <PageNumber />
      </Letter>,
      addresses,
    );
    const second = (await readPdf(pdf)).filter(({ page }) => page === 2);

    expect(second.map(({ text }) => text).join("")).toBe("TwoPage 2 of 2");
  });

  it("names every missing address field", async () => {
    const letter = <Letter>Body</Letter>;

    expect(await problemsOf(letter, { from, to: { ...to, name: " ", zip: "" } })).toEqual([
      { code: "address_incomplete", address: "to", missing: ["name", "zip"] },
    ]);
    expect(await problemsOf(letter, {} as never)).toEqual([
      {
        code: "address_incomplete",
        address: "from",
        missing: ["name", "line1", "city", "state", "zip"],
      },
      {
        code: "address_incomplete",
        address: "to",
        missing: ["name", "line1", "city", "state", "zip"],
      },
    ]);
  });

  it("leaves the space right of the addresses empty on certified mail", async () => {
    const { pdf } = await render(
      <Letter>
        <Letterhead />
        <p>Body</p>
      </Letter>,
      { ...addresses, certified: true },
    );
    const letterhead = (await readPdf(pdf)).findLast(({ text }) => text.includes("Juniper"));

    expect(await printedLines(pdf, recipientWindow)).toHaveLength(3);
    expect(await hasInk(pdf, 1, [3.6, 0, 8.5, 3.25])).toBe(false);
    expect((await readPdf(pdf)).filter(({ text }) => text.includes("Juniper"))).toHaveLength(2);
    expect(letterhead?.baseline).toBeLessThan((await find(pdf, "Body")).baseline);
  });

  it("starts at the top margin when the addresses are printed elsewhere, certified or not", async () => {
    for (const certified of [false, true]) {
      const { pdf } = await render(
        <Letter>
          <Letterhead />
          <p>Body</p>
        </Letter>,
        { from: { name: from.name }, certified, addressSpace: false },
      );
      const letterhead = await find(pdf, "Juniper");
      const body = await find(pdf, "Body");

      expect(letterhead.left).toBeCloseTo(0.875, 2);
      expect(letterhead.baseline).toBeLessThan(1.1);
      expect(body.baseline).toBeGreaterThan(letterhead.baseline + 0.2);
      expect(body.baseline).toBeLessThan(2);
      expect(await readPdf(pdf)).toHaveLength(2);
    }
  });

  it("starts later pages at the top margin", async () => {
    const { pdf, pages } = await render(
      <Letter>
        <p>One</p>
        <PageBreak />
        <div>Two</div>
      </Letter>,
      addresses,
    );
    const second = await find(pdf, "Two");

    expect(pages).toBe(2);
    expect(second.page).toBe(2);
    expect(second.baseline).toBeLessThan(1.1);
  });
});

describe("pages", () => {
  it("numbers every page of a long letter", async () => {
    const { pdf, pages } = await render(
      <Letter>
        {paragraphs(60)}
        <PageNumber />
      </Letter>,
      addresses,
    );
    const footers = Array.from({ length: pages }, () => "");

    for (const item of await readPdf(pdf)) {
      if (item.baseline > 10.25) footers[item.page - 1] += item.text;
    }

    expect(footers).toEqual(["Page 1 of 3", "Page 2 of 3", "Page 3 of 3"]);
    expect(await hasInk(pdf, 1, [3, 10.25, 5.5, 10.8])).toBe(true);
    expect(await hasInk(pdf, 1, [0, 10.8, 8.5, 11])).toBe(false);
  });

  it("moves a kept block to the next page whole", async () => {
    const letter = (tail: ReactNode) =>
      render(
        <Letter>
          <div style={{ height: "6in" }} />
          {tail}
        </Letter>,
        addresses,
      );
    const block = (
      <>
        <div style={{ height: "0.8in" }}>First</div>
        <div>Last</div>
      </>
    );
    const split = (await letter(<div>{block}</div>)).pdf;
    const kept = (await letter(<KeepTogether>{block}</KeepTogether>)).pdf;

    expect([(await find(split, "First")).page, (await find(split, "Last")).page]).toEqual([1, 2]);
    expect([(await find(kept, "First")).page, (await find(kept, "Last")).page]).toEqual([2, 2]);
  });

  it("allows exactly maxPages and rejects one more", async () => {
    const twoPages = (
      <Letter>
        <PageBreak />
        <p>Two</p>
      </Letter>
    );

    expect((await render(twoPages, { ...addresses, maxPages: 2 })).pages).toBe(2);
    expect(await problemsOf(twoPages, { ...addresses, maxPages: 1 })).toEqual([
      { code: "too_many_pages", pages: 2, maxPages: 1 },
    ]);
  });
});

describe("styles", () => {
  it("lets Tailwind classes override the built-in letterhead style", async () => {
    const { pdf } = await render(
      <Letter>
        <Letterhead className="text-[20pt]">Brand</Letterhead>
        <p>Body</p>
      </Letter>,
      addresses,
    );

    expect((await find(pdf, "Brand")).size).toBeCloseTo(20, 1);
    expect((await find(pdf, "Body")).size).toBeCloseTo(11, 1);
  });

  it("accepts a class defined in a style tag, but not a longer name that starts with it", async () => {
    const style = "div .note { font-size: 20pt }";

    const { pdf } = await render(
      <Letter>
        <style>{style}</style>
        <p className="note">Note</p>
      </Letter>,
      addresses,
    );

    expect((await find(pdf, "Note")).size).toBeCloseTo(20, 1);
    expect(
      await problemsOf(
        <Letter>
          <style>{".note-large { color: red }"}</style>
          <p className="note">Note</p>
        </Letter>,
      ),
    ).toEqual([{ code: "unknown_class", className: "note" }]);
  });

  it("ignores classes that only matter on a screen", async () => {
    await expect(
      render(
        <Letter>
          <p className="cursor-pointer transition antialiased select-none">Body</p>
        </Letter>,
        addresses,
      ),
    ).resolves.toMatchObject({ pages: 1 });
  });
});

describe("problems", () => {
  it("reports every problem at once", async () => {
    const missingImage = new URL("missing.png", import.meta.url).href;
    const problems = await problemsOf(
      <Letter>
        <Letterhead />
        <p className="font-bold txt-lg columns-2">Body</p>
        <p style={{ fontFamily: "Brand", color: "rde" }}>Body</p>
        <img src={missingImage} alt="" />
        <img src="./logo.png" alt="" />
        <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" />
      </Letter>,
      { addressSpace: false },
    );

    expect(problems.map(({ code }) => code).toSorted()).toEqual([
      "image_not_loaded",
      "image_not_loaded",
      "image_not_loaded",
      "letterhead_empty",
      "unknown_class",
      "unknown_font",
      "unsupported_css",
      "unsupported_css",
    ]);
    expect(problems).toContainEqual({ code: "unknown_class", className: "txt-lg" });
    expect(problems).toContainEqual({ code: "unknown_font", family: "Brand" });
    expect(problems).toContainEqual({ code: "unsupported_css", property: "color", value: "rde" });
    expect(problems).toContainEqual({ code: "unsupported_css", property: "columns", value: "2" });
  });

  it("names characters no font can draw instead of printing them wrong", async () => {
    expect(
      await problemsOf(
        <Letter>
          <p>Dear 山田:</p>
        </Letter>,
      ),
    ).toEqual([{ code: "missing_characters", characters: ["山", "田"] }]);
  });

  it("reports a font that is not a font once, without also calling it unknown", async () => {
    expect(
      await problemsOf(
        <Letter style={{ fontFamily: "Brand" }}>
          <Font family="Brand" src={new TextEncoder().encode("<html>")} />
          <p>Body</p>
        </Letter>,
      ),
    ).toEqual([{ code: "font_not_loaded", family: "Brand", reason: "It is not a font file." }]);
  });

  it("requires exactly one Letter", async () => {
    expect(await problemsOf(<p>Body</p>)).toEqual([{ code: "letter_count", count: 0 }]);
    expect(
      await problemsOf(
        <>
          <Letter>One</Letter>
          <Letter>Two</Letter>
        </>,
      ),
    ).toEqual([{ code: "letter_count", count: 2 }]);
  });
});
