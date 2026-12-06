import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names, and the last of two conflicting Tailwind classes wins: `cn("px-2", props.className)`. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
