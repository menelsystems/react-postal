import { fromJsx } from "@takumi-rs/helpers/jsx";
import { PdfRenderer } from "takumi-pdf";
import type { ReactNode } from "react";
import { isPrintableImage, loadBytes } from "./assets.ts";
import { classes } from "./components.tsx";
import { LetterContext } from "./context.ts";
import type { LetterContextValue } from "./context.ts";
import { LetterError } from "./errors.ts";
import type { LetterProblem } from "./errors.ts";
import { inches, margin, page } from "./page.ts";
import { compileClasses } from "./tailwind.ts";

/** Options for `render()`. */
export type RenderOptions = {
  /** The sender. An empty `<Letterhead />` prints this name. */
  readonly from?: { readonly name: string };
  /**
   * Keeps the top of page one empty for addresses that show through a window envelope. Set it to
   * `false` when they are printed on the envelope or on a cover page. Defaults to `true`.
   */
  readonly addressSpace?: boolean;
  /** Also keeps the certified mail barcode's part of the address space empty. Defaults to `false`. */
  readonly certified?: boolean;
  /** Throws a `LetterError` if the letter needs more pages than this. */
  readonly maxPages?: number;
};

/** A letter ready to print. */
export type RenderedLetter = {
  readonly pdf: Uint8Array<ArrayBuffer>;
  /** The number of printed sides, not sheets. */
  readonly pages: number;
};

type Tree = Awaited<ReturnType<typeof fromJsx>>["node"];
type Needs = Parameters<Awaited<ReturnType<LetterRenderer["binding"]>>["needs"]>;

class LetterRenderer extends PdfRenderer {
  async binding() {
    const { inner } = await this.ready();

    return inner;
  }

  async inspect(node: Tree, options: NonNullable<Needs[1]>) {
    return (await this.binding()).needs(node, options);
  }
}

const screenOnly =
  /^(?:-(?!-)|mso-|cursor$|user-select$|pointer-events$|touch-action$|will-change$|appearance$|resize$|transition|animation|scroll-|caret-)/;

const kebab = (property: string) =>
  property.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const collect = (node: Tree, classNames: Set<string>, dataImages: Set<string>) => {
  for (const className of node.className?.split(/\s+/) ?? []) {
    if (className !== "") classNames.add(className);
  }

  if (node.type === "image" && typeof node.src === "string" && node.src.startsWith("data:")) {
    dataImages.add(node.src);
  }

  if (node.type === "container") {
    for (const child of node.children ?? []) collect(child, classNames, dataImages);
  }
};

const loadImage = async (src: string) => {
  const loaded = await loadBytes(src);

  if ("bytes" in loaded && !isPrintableImage(loaded.bytes)) {
    return { src, reason: "It is not a PNG, JPEG, WebP or SVG." };
  }

  return { src, ...loaded };
};

const shorten = (src: string) => (src.length > 100 ? `${src.slice(0, 100)}…` : src);

const countPages = (pdf: Uint8Array) => {
  const count = /\/Type\s*\/Pages\s*\/Count\s+(\d+)/.exec(
    new TextDecoder("latin1").decode(pdf),
  )?.[1];

  if (count === undefined)
    throw new Error("react-postal could not count the pages in the PDF it made.");

  return Number(count);
};

const bandInset = 20;

export type Overlay = { readonly first: ReactNode; readonly rest: ReactNode };

const pageBand = (content: ReactNode) => (
  <div style={{ width: inches(page.width), height: inches(page.height) }}>
    <div style={{ position: "relative", marginTop: -bandInset }}>{content}</div>
  </div>
);

const footerBand = ({ font, pageNumber }: LetterContextValue) =>
  pageNumber === undefined ? undefined : (
    <div className={font.className} style={{ width: "100%", ...font.style }}>
      <div className={classes("postal-page-number", pageNumber.className)} style={pageNumber.style}>
        Page <span className="pageNumber" /> of <span className="totalPages" />
      </div>
    </div>
  );

const readTree = async (element: ReactNode) => (await fromJsx(element)).node;

export const renderWith = async (
  element: ReactNode,
  { from, addressSpace = true, certified = false, maxPages }: RenderOptions = {},
  overlay?: Overlay,
): Promise<RenderedLetter> => {
  const letter: LetterContextValue = {
    addressSpace,
    certified,
    from: from?.name,
    fonts: [],
    letters: 0,
    emptyLetterhead: false,
    font: {},
    pageNumber: undefined,
  };
  const { node, css: authorCss } = await fromJsx(
    <LetterContext.Provider value={letter}>{element}</LetterContext.Provider>,
  );
  const footer = footerBand(letter);
  const bands = {
    ...(footer === undefined ? {} : { footer: await readTree(footer) }),
    ...(overlay === undefined
      ? {}
      : {
          header: await readTree(pageBand(overlay.rest)),
          pages: { first: { header: await readTree(pageBand(overlay.first)) } },
        }),
  };
  const problems: LetterProblem[] = [];

  if (letter.letters !== 1) problems.push({ code: "letter_count", count: letter.letters });

  if (letter.emptyLetterhead) problems.push({ code: "letterhead_empty" });

  const classNames = new Set<string>();
  const dataImages = new Set<string>();
  collect(node, classNames, dataImages);

  if (bands.footer !== undefined) collect(bands.footer, classNames, dataImages);

  const tailwind = await compileClasses(classNames, authorCss.join("\n"));

  for (const className of tailwind.unknown) problems.push({ code: "unknown_class", className });

  const css = [tailwind.css, ...authorCss];
  const renderer = new LetterRenderer();

  try {
    const failedFonts = new Set<string>();

    await Promise.all(
      letter.fonts.map(async ({ family, src, weight, style }) => {
        const loaded = src instanceof Uint8Array ? { bytes: src } : await loadBytes(src);

        if ("bytes" in loaded) {
          try {
            await renderer.registerFont({
              name: family,
              data: loaded.bytes,
              ...(weight === undefined ? {} : { weight }),
              ...(style === undefined ? {} : { style }),
            });

            return;
          } catch {
            problems.push({ code: "font_not_loaded", family, reason: "It is not a font file." });
          }
        } else {
          problems.push({ code: "font_not_loaded", family, reason: loaded.reason });
        }

        failedFonts.add(family);
      }),
    );

    const needs = await renderer.inspect(node, { ...bands, size: "letter", css });
    const images = await Promise.all([...new Set([...needs.images, ...dataImages])].map(loadImage));

    for (const image of images) {
      if ("reason" in image) {
        problems.push({ code: "image_not_loaded", src: shorten(image.src), reason: image.reason });
      }
    }

    for (const { property, value } of needs.ignoredDeclarations) {
      if (!screenOnly.test(kebab(property))) {
        problems.push({ code: "unsupported_css", property: kebab(property), value });
      }
    }

    for (const family of needs.unresolvedFamilies) {
      if (!failedFonts.has(family)) problems.push({ code: "unknown_font", family });
    }

    if (needs.missingCharacters.length > 0 && failedFonts.size === 0) {
      problems.push({ code: "missing_characters", characters: needs.missingCharacters });
    }

    if (problems.length > 0) throw new LetterError(problems);

    const pdf = await renderer.render(node, {
      ...bands,
      size: "letter",
      margin: {
        top: margin.top * 96,
        right: margin.right * 96,
        bottom: margin.bottom * 96,
        left: margin.left * 96,
      },
      css,
      images: images.flatMap((image) =>
        "bytes" in image ? [{ src: image.src, data: image.bytes }] : [],
      ),
    });
    const pages = countPages(pdf);

    if (maxPages !== undefined && pages > maxPages) {
      throw new LetterError([{ code: "too_many_pages", pages, maxPages }]);
    }

    return { pdf, pages };
  } finally {
    renderer.free();
  }
};

/**
 * Renders a `<Letter>` to a print-ready PDF. The same letter always gives the same bytes.
 *
 * @returns The PDF and its page count. Rejects with a `LetterError` listing every image, font,
 * class or CSS property that would not print as written.
 */
export const render = (element: ReactNode, options?: RenderOptions): Promise<RenderedLetter> =>
  renderWith(element, options);
