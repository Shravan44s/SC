import { createContext } from "react";

/** Leaves a stop for the outer valley view, from however deep you are. The close button in every explorer uses it. */
export const ExitStop = createContext<() => void>(() => {});

/** Called once a stop's interior has drawn its first frames and can be shown. */
export const StopDrawn = createContext<() => void>(() => {});
