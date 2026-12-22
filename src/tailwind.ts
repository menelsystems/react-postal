import { compile, Polyfills } from "tailwindcss";
import theme from "tailwindcss/theme.css?raw";

const source = `
@layer theme, postal, utilities;
@layer theme { ${theme} }
@layer postal {
  .postal-letter { position: relative; font-size: 11pt; line-height: 1.45; }
  .postal-letterhead { font-size: 14pt; font-weight: 700; line-height: 1.25; }
  .postal-page-number { width: 100%; padding-bottom: 0.1in; text-align: center; font-size: 9pt; line-height: 1; }
}
@layer utilities { @tailwind utilities; }
`;

const reserved = new Set([
  "postal-letter",
  "postal-letterhead",
  "postal-page-number",
  "pageNumber",
  "totalPages",
]);

const isDefinedIn = (className: string, css: string) => {
  const selector = `.${className}`;

  for (let at = css.indexOf(selector); at !== -1; at = css.indexOf(selector, at + 1)) {
    if (!/[\w-]/.test(css[at + selector.length] ?? "")) return true;
  }

  return false;
};

export const compileClasses = async (classNames: ReadonlySet<string>, authorCss: string) => {
  const compiler = await compile(source, { polyfills: Polyfills.None });
  let css = compiler.build([]);
  const unknown: string[] = [];

  for (const className of classNames) {
    if (reserved.has(className)) continue;

    const next = compiler.build([className]);

    if (next === css && !isDefinedIn(className, authorCss)) unknown.push(className);

    css = next;
  }

  return { css, unknown };
};
