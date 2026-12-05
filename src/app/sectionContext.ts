import { createContext, useContext } from "react";

/** True inside a section that already shows its own title and tabs. */
export const SectionContext = createContext(false);
export const useInsideSection = () => useContext(SectionContext);
