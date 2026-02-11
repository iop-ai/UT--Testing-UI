/**
 * lib/utils.ts — Shared CSS class-name utility.
 *
 * Combines clsx (conditional class joining) with tailwind-merge (resolves
 * conflicting Tailwind classes so the last one wins).  Imported by every
 * shadcn/ui component and any file that needs dynamic class composition.
 */

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Merge class-name values, resolving Tailwind conflicts automatically. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
