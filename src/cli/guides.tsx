import type { CSSProperties } from "react";
import { addressBand, inches, page, printMargin, recipientBox, returnAddressBox } from "../page.ts";

type Box = {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
};

const place = ({ top, left, width, height }: Box): CSSProperties => ({
  position: "absolute",
  boxSizing: "border-box",
  top: inches(top),
  left: inches(left),
  width: inches(width),
  height: inches(height),
});

const Window = ({ box, name }: { readonly box: Box; readonly name: string }) => (
  <div
    style={{
      ...place(box),
      padding: "3pt",
      border: "0.75pt solid #1d4fb4",
      backgroundColor: "rgb(29 79 180 / 0.08)",
      color: "#1d4fb4",
      fontSize: "7pt",
      lineHeight: 1,
      textAlign: "right",
    }}
  >
    {name}
  </div>
);

const Fold = ({ top }: { readonly top: number }) => (
  <div
    style={{
      ...place({ top, left: 0, width: page.width, height: 0 }),
      borderTop: "0.75pt dashed #c2410c",
    }}
  />
);

const everyPage = (
  <>
    <div
      style={{
        ...place({
          top: printMargin.vertical,
          left: printMargin.horizontal,
          width: page.width - printMargin.horizontal * 2,
          height: page.height - printMargin.vertical * 2,
        }),
        border: "0.75pt dashed #9ca3af",
      }}
    />
    <Fold top={page.height / 3} />
    <Fold top={(page.height * 2) / 3} />
  </>
);

export const guides = ({
  addressSpace,
  certified,
}: {
  readonly addressSpace: boolean;
  readonly certified: boolean;
}) => ({
  rest: everyPage,
  first: addressSpace ? (
    <>
      {everyPage}
      <Window box={returnAddressBox} name="Return address" />
      <Window box={recipientBox} name="Recipient address" />
      {certified ? (
        <Window
          box={{
            top: returnAddressBox.top,
            left: addressBand.letterheadLeft,
            width: page.width - printMargin.horizontal - addressBand.letterheadLeft,
            height: addressBand.bottom - returnAddressBox.top,
          }}
          name="Certified mail barcode"
        />
      ) : null}
    </>
  ) : (
    everyPage
  ),
});
