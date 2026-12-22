import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export type PrintedText = {
  readonly page: number;
  readonly text: string;
  readonly left: number;
  readonly right: number;
  readonly baseline: number;
  readonly size: number;
};

export const readPdf = async (pdf: Uint8Array): Promise<readonly PrintedText[]> => {
  const document = await getDocument({ data: pdf.slice(), verbosity: 0 }).promise;
  const printed: PrintedText[] = [];

  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const { height } = page.getViewport({ scale: 1 });

    for (const item of (await page.getTextContent()).items) {
      if (!("str" in item) || item.str.trim() === "") continue;

      const [, , , size = 0, x = 0, y = 0] = item.transform as number[];

      printed.push({
        page: number,
        text: item.str,
        left: x / 72,
        right: (x + item.width) / 72,
        baseline: (height - y) / 72,
        size: Math.abs(size),
      });
    }
  }

  return printed;
};

export const hasInk = async (
  pdf: Uint8Array,
  number: number,
  [left, top, right, bottom]: readonly [number, number, number, number],
) => {
  const document = await getDocument({ data: pdf.slice(), verbosity: 0 }).promise;
  const page = await document.getPage(number);
  const viewport = page.getViewport({ scale: 100 / 72 });
  const canvas = createCanvas(viewport.width, viewport.height);

  await page.render({ canvas: canvas as never, viewport }).promise;

  const { data } = canvas
    .getContext("2d")
    .getImageData(left * 100, top * 100, (right - left) * 100, (bottom - top) * 100);

  return data.some((value, index) => index % 4 !== 3 && value < 200);
};
