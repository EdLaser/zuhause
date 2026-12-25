import type { Plan } from "./schema.ts";

/** A project's content, as far as people can change it at the same time. */
export interface ProjectContent {
  name: string;
  plan: Plan;
}

/** Same content; key order and keys set to undefined do not count, as they are lost in storage. */
export function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => sameContent(x[k], y[k]));
}

/** Thrown inside this module when both sides changed the same thing differently. */
class Conflict extends Error {}

/** The side that changed wins; if both did, they have to agree. */
function pick<T>(base: T, mine: T, theirs: T): T {
  if (sameContent(mine, theirs) || sameContent(base, mine)) return theirs;
  if (sameContent(base, theirs)) return mine;
  throw new Conflict();
}

/** Merges field by field, so one person can move a piece while another renames it. */
function mergeFields<T extends object>(base: T, mine: T, theirs: T): T {
  const keys = new Set([...Object.keys(mine), ...Object.keys(theirs)]) as Set<keyof T>;
  const merged = {} as T;
  for (const key of keys) {
    const value = pick(base[key], mine[key], theirs[key]);
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

/** Merges lists by id: additions, changes and removals of both sides. */
function mergeItems<T extends { id: string }>(
  base: readonly T[] = [],
  mine: readonly T[] = [],
  theirs: readonly T[] = [],
  byField = true,
): T[] {
  const [b, m, t] = [base, mine, theirs].map((list) => new Map(list.map((i) => [i.id, i])));
  return [...new Set([...t!.keys(), ...m!.keys()])].flatMap((id) => {
    const [was, my, their] = [b!.get(id), m!.get(id), t!.get(id)];
    if (byField && was && my && their) return mergeFields(was, my, their);
    return pick(was, my, their) ?? [];
  });
}

/**
 * Brings together what two people changed since `base`. Undefined when both changed the same
 * thing in different ways: then a person has to decide.
 */
export function mergeProject(
  base: ProjectContent,
  mine: ProjectContent,
  theirs: ProjectContent,
): ProjectContent | undefined {
  const [b, m, t] = [base.plan, mine.plan, theirs.plan];
  try {
    const rooms = mergeItems(b.rooms, m.rooms, t.rooms);
    // An opening's place on the wall is made of several fields that only make sense together.
    const openings = mergeItems(b.openings, m.openings, t.openings, false)
      // One person may have removed the room the other just put a door into.
      .filter((o) => rooms.some((r) => r.id === o.room));
    const underlay = pick(b.underlay, m.underlay, t.underlay);
    const style = pick(b.style, m.style, t.style);
    const ceilingHeight = pick(b.ceilingHeight, m.ceilingHeight, t.ceilingHeight);
    return {
      name: pick(base.name, mine.name, theirs.name),
      plan: {
        rooms,
        furniture: mergeItems(b.furniture, m.furniture, t.furniture),
        ...(openings.length && { openings }),
        ...(underlay && { underlay }),
        ...(style && { style }),
        ...(ceilingHeight && { ceilingHeight }),
      },
    };
  } catch (error) {
    if (error instanceof Conflict) return undefined;
    throw error;
  }
}
