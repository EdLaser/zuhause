/** Primary colour planes for rooms, assigned in drawing order. `ink` is the text colour on the plane. */
export const ROOM_PLANES = [
  { fill: "var(--yellow)", ink: "var(--ink)" },
  { fill: "var(--blue)", ink: "var(--paper)" },
  { fill: "var(--red)", ink: "var(--paper)" },
  { fill: "var(--grey)", ink: "var(--ink)" },
  { fill: "var(--paper)", ink: "var(--ink)" },
] as const;

export const roomPlane = (index: number) => ROOM_PLANES[index % ROOM_PLANES.length]!;

/** Height drawn as an up-right extrusion: this share of the real height, in plan millimetres. */
export const EXTRUSION = 0.1;

/** One scale for every plan and room thumbnail (1 px = 12 cm), so sizes compare across views. */
export const PLAN_THUMB_MM_PER_PX = 120;
