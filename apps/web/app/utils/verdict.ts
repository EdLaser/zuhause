import {
  containsPoint,
  type FurnitureItem,
  type PlacementIssue,
  type Plan,
  type Point,
  type ResizeRefusal,
} from "@zuhause/core";

export interface Verdict {
  fits: boolean;
  /** Short answer: "Passt" or "Passt so nicht". */
  headline: string;
  /** One sentence per finding, each with the measurement that proves it. */
  findings: string[];
  /** Concrete next step, if one can be named. */
  suggestion?: string;
}

/** Rounds millimetres up to whole centimetres, so a 0.4 cm overlap still reads as 1 cm. */
export const ceilCm = (mm: number) => Math.max(1, Math.ceil(mm / 10 - 1e-9));

function directionWord(d: Point): string | undefined {
  const ax = Math.abs(d.x);
  const ay = Math.abs(d.y);
  if (Math.max(ax, ay) < 0.9) return undefined;
  if (ax > ay) return d.x < 0 ? "nach links" : "nach rechts";
  return d.y < 0 ? "nach oben" : "nach unten";
}

/** Explains in German whether `item` fits and, if not, by how much and what to do. */
export function describePlacement(
  item: FurnitureItem,
  issues: PlacementIssue[],
  plan: Plan,
): Verdict {
  const name = (id: string) =>
    plan.furniture.find((f) => f.id === id)?.name ?? "einem anderen Möbel";
  const roomName = (id?: string) => plan.rooms.find((r) => r.id === id)?.name;

  if (issues.length === 0) {
    const room = plan.rooms.find((r) => containsPoint(r.outline, item.position));
    return {
      fits: true,
      headline: "Passt",
      findings: [room ? `Steht frei in „${room.name}“.` : "Steht frei."],
    };
  }

  const findings: string[] = [];
  let suggestion: string | undefined;
  for (const issue of issues) {
    if (issue.kind === "collision") {
      findings.push(`Überlappt ${ceilCm(issue.depth)} cm mit „${name(issue.with)}“.`);
      const word = directionWord(issue.direction);
      suggestion ??= word ? `Rück „${item.name}“ ${ceilCm(issue.depth)} cm ${word}.` : undefined;
    } else if (issue.kind === "door") {
      findings.push(`Steht ${ceilCm(issue.depth)} cm im Schwenkbereich einer Tür.`);
      const word = directionWord(issue.direction);
      suggestion ??= word ? `Rück „${item.name}“ ${ceilCm(issue.depth)} cm ${word}.` : undefined;
    } else {
      const room = roomName(issue.room);
      findings.push(
        room
          ? `Ragt ${ceilCm(issue.depth)} cm über die Wand von „${room}“ hinaus.`
          : "Steht in keinem Raum.",
      );
    }
  }
  return { fits: false, headline: "Passt so nicht", findings, ...(suggestion && { suggestion }) };
}

/** Status word for list rows. */
export function statusLabel(issues: PlacementIssue[] | undefined): string {
  if (!issues?.length) return "Passt";
  if (issues.some((i) => i.kind === "collision")) return "Überlappt";
  return issues.some((i) => i.kind === "outside") ? "Ragt raus" : "Vor der Tür";
}

/** Why a wall stays where it is. */
export const RESIZE_NOTES: Record<ResizeRefusal, string> = {
  shape: "Das geht nicht: Eine Wand dieses Raums oder eines Nachbarraums würde zu kurz.",
  opening: "Das geht nicht: Eine Tür oder ein Fenster hätte in der Wand keinen Platz mehr.",
};
