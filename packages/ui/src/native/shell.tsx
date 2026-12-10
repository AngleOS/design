import { type ComponentType, createContext, type ReactNode, useContext } from "react";

/**
 * What a native app tells the layout components once, at its root: the brand's mark for the empty states, and how to
 * go to an app path (expo-router's `router.push`). Without `navigate`, an empty state's link opens with React Native's
 * Linking.
 */
export type Shell = {
  mark?: ComponentType;
  navigate?: (href: string) => void;
};

const ShellContext = createContext<Shell>({});

export function ShellProvider({ children, ...shell }: Shell & { children: ReactNode }) {
  return <ShellContext value={shell}>{children}</ShellContext>;
}

export function useShell(): Shell {
  return useContext(ShellContext);
}
