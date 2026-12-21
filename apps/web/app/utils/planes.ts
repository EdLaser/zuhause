/** Primary colour planes for rooms, assigned in drawing order. `ink` is the text colour on the plane. */
export const ROOM_PLANES = [
  { fill: "var(--yellow)", ink: "var(--ink)" },
  { fill: "var(--blue)", ink: "var(--paper)" },
  { fill: "var(--red)", ink: "var(--paper)" },
  { fill: "var(--grey)", ink: "var(--ink)" },
  { fill: "var(--paper)", ink: "var(--ink)" },
] as const;

export const roomPlane = (index: number) => ROOM_PLANES[index % ROOM_PLANES.length]!;
