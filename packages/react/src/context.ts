import { createContext, useContext } from "react";
import type { BlockProps, FontProps } from "./components.tsx";

export type LetterContextValue = {
  readonly addressSpace: boolean;
  readonly certified: boolean;
  readonly from: string | undefined;
  readonly fonts: FontProps[];
  letters: number;
  emptyLetterhead: boolean;
  font: Pick<BlockProps, "className" | "style">;
  pageNumber: Pick<BlockProps, "className" | "style"> | undefined;
};

export const LetterContext = createContext<LetterContextValue | undefined>(undefined);

export const useLetter = (component: string): LetterContextValue => {
  const letter = useContext(LetterContext);

  if (letter === undefined) {
    throw new Error(
      `<${component}> only works inside render() from @standardletter/react. If it is, check that only one copy of @standardletter/react is installed.`,
    );
  }

  return letter;
};
