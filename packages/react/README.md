# @standardletter/react

Write paper letters in React and render them to print-ready PDFs. No browser needed.

> This is an early version, so a minor release can change the API.

```sh
npm install @standardletter/react react
```

```tsx
import { Letter, Letterhead, render } from "@standardletter/react";

const PastDueNotice = ({ invoice }: { invoice: string }) => (
  <Letter>
    <Letterhead />
    <h1 className="text-base font-bold">Invoice {invoice} is past due</h1>
    <p>We have not received your payment for water service in November.</p>
  </Letter>
);

const { pdf, pages } = await render(<PastDueNotice invoice="1042" />, {
  from: {
    name: "Juniper Water Co.",
    line1: "12 Example Road",
    city: "Springfield",
    state: "TX",
    zip: "00000",
  },
  to: {
    name: "Rosa Example",
    line1: "400 Sample Street",
    city: "Springfield",
    state: "TX",
    zip: "00000",
  },
});
```

Inside `<Letter>`, use plain HTML and Tailwind classes. `<Letter>` prints both addresses at the top of page one, where they show through a window envelope. `@standardletter/react` does not print the stamp.

## Envelopes

Where the addresses are printed decides how page one looks:

| Addresses                       | Page one                         | Option                |
| ------------------------------- | -------------------------------- | --------------------- |
| On page one, behind windows     | Both addresses, then your letter | none, the default     |
| On the outside of the envelope  | Your letter starts at the top    | `addressSpace: false` |
| On a cover page before page one | Your letter starts at the top    | `addressSpace: false` |

```tsx
await render(<PastDueNotice invoice="1042" />, { from, addressSpace: false });
```

An address has `name`, `line1`, `city`, `state` and `zip`, and can also have `company` and `line2`. It prints in 10pt Geist, or as small as 8pt when it is long. Characters Geist lacks come from the fonts you add with `<Font>`.

## Components

| Component        | What it does                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `<Letter>`       | A US Letter page that flows onto more pages as needed.                                                                            |
| `<Letterhead>`   | Your name or logo, to the right of the addresses. On certified mail it moves below them. Without children, it prints `from.name`. |
| `<Font>`         | Loads a font file from bytes or an `https:`, `file:` or `data:` URL.                                                              |
| `<PageBreak>`    | Starts a new page.                                                                                                                |
| `<KeepTogether>` | Moves a block to the next page instead of splitting it.                                                                           |
| `<PageNumber>`   | Prints "Page 1 of 3" at the bottom of every page.                                                                                 |

```tsx
<Letter style={{ fontFamily: "Brand" }}>
  <Font family="Brand" src={new URL("./brand.woff2", import.meta.url)} />
  <Letterhead>
    <img src={new URL("./logo.png", import.meta.url).href} alt="Juniper Water" />
  </Letterhead>
</Letter>
```

## `render(element, options)`

| Option         | What it does                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| `from`         | The return address. An empty `<Letterhead />` prints `from.name`.                                            |
| `to`           | The recipient's address.                                                                                     |
| `addressSpace` | Set it to `false` to print no addresses and start your letter at the top. `from` and `to` are then optional. |
| `certified`    | Keeps the space right of the addresses empty for the certified mail barcode.                                 |
| `maxPages`     | Fails instead of returning a letter with more pages than this.                                               |

A letter that would print wrong throws a `LetterError` instead of returning a PDF. Its `problems` list covers incomplete addresses, addresses too long for the envelope window, missing images and fonts, misspelled Tailwind classes, CSS that cannot be printed, and characters no font can draw.

It runs in Node.js 22 and later, and in Cloudflare Workers. Rendering takes more CPU time than the free Workers plan allows.

## Preview

```sh
postal dev letters
```

This shows every `.tsx` file in `letters` that has a default export, and reloads when you save. The guides mark the envelope windows, the folds and the edge of the printable area. Set `PreviewProps` on a component to give it sample data:

```tsx
PastDueNotice.PreviewProps = { invoice: "1042" };
```

## Limits

- US Letter is the only paper size.
- The addresses are placed for common #10 double-window envelopes. 9 x 12 envelopes often have larger windows, so use a cover page for those.
- Content outside the page margins is cut off.
- CSS support comes from [Takumi](https://takumi.kane.tw/docs/pdf), which covers less than a browser does.

## Development

From the repository root, run `mise install` and `pnpm install`. Then, in `packages/react`:

```sh
pnpm check
pnpm build && pnpm example
```

MIT licensed. Made by Standard Letter Company.
