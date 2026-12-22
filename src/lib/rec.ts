import { createContext, useContext } from "react";
import type { Recommendation } from "./score";
export const RecContext = createContext<Recommendation | null>(null);
export const useRec = () => useContext(RecContext)!;
