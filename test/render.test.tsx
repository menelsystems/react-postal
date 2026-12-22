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
} from "react-postal";
import type { ReactNode } from "react";
import { hasInk, readPdf } from "./read-pdf.ts";

const from = { name: "Juniper Water Co." };

const find = async (pdf: Uint8Array, text: string) => {
  const match = (await readPdf(pdf)).find((item) => item.text.includes(text));

  if (match === undefined) throw new Error(`"${text}" was not printed`);

  return match;
};

const problemsOf = async (element: ReactNode, options?: Parameters<typeof render>[1]) => {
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

describe("address space", () => {
  it("prints the letterhead right of the addresses and the body below them", async () => {
    const { pdf } = await render(
      <Letter>
        <Letterhead />
        <p>Body</p>
      </Letter>,
      { from },
    );
    const letterhead = await find(pdf, "Juniper");
    const body = await find(pdf, "Body");

    expect(letterhead.left).toBeCloseTo(4.875, 2);
    expect(letterhead.baseline).toBeLessThan(1.1);
    expect(body.left).toBeCloseTo(0.875, 2);
    expect(body.baseline).toBeGreaterThan(3.25);
    expect(await hasInk(pdf, 1, [4.875, 0.75, 7.625, 1.25])).toBe(true);
    expect(await hasInk(pdf, 1, [0, 0, 4.8, 3.25])).toBe(false);
  });

  it("leaves everything above the body empty on certified mail", async () => {
    const { pdf } = await render(
      <Letter>
        <Letterhead />
        <p>Body</p>
      </Letter>,
      { from, certified: true },
    );

    expect(await hasInk(pdf, 1, [0, 0, 8.5, 3.25])).toBe(false);
    expect((await find(pdf, "Juniper")).baseline).toBeLessThan((await find(pdf, "Body")).baseline);
  });

  it("starts at the top margin when the addresses are printed elsewhere, certified or not", async () => {
    for (const certified of [false, true]) {
      const { pdf } = await render(
        <Letter>
          <Letterhead />
          <p>Body</p>
        </Letter>,
        { from, certified, addressSpace: false },
      );
      const letterhead = await find(pdf, "Juniper");
      const body = await find(pdf, "Body");

      expect(letterhead.left).toBeCloseTo(0.875, 2);
      expect(letterhead.baseline).toBeLessThan(1.1);
      expect(body.baseline).toBeGreaterThan(letterhead.baseline + 0.2);
      expect(body.baseline).toBeLessThan(2);
    }
  });

  it("starts later pages at the top margin", async () => {
    const { pdf, pages } = await render(
      <Letter>
        <p>One</p>
        <PageBreak />
        <div>Two</div>
      </Letter>,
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

    expect((await render(twoPages, { maxPages: 2 })).pages).toBe(2);
    expect(await problemsOf(twoPages, { maxPages: 1 })).toEqual([
      { code: "too_many_pages", pages: 2, maxPages: 1 },
    ]);
  });
});

describe("styles", () => {
  it("lets Tailwind classes override the built-in letterhead style", async () => {
    const { pdf } = await render(
      <Letter>
        <Letterhead className="text-[20pt]" />
        <p>Body</p>
      </Letter>,
      { from },
    );

    expect((await find(pdf, "Juniper")).size).toBeCloseTo(20, 1);
    expect((await find(pdf, "Body")).size).toBeCloseTo(11, 1);
  });

  it("accepts a class defined in a style tag, but not a longer name that starts with it", async () => {
    const style = "div .note { font-size: 20pt }";

    const { pdf } = await render(
      <Letter>
        <style>{style}</style>
        <p className="note">Note</p>
      </Letter>,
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
