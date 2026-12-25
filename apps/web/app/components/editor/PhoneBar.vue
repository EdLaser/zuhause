<script setup lang="ts">
import { area } from "@zuhause/core";
import type { PhonePart } from "~/composables/usePhoneEditor";

/**
 * The bar at the thumb on phones. With nothing selected it opens the lists; with a room, a piece or
 * a door selected it says what that is and offers what can be done with it.
 */
const editor = useEditor();
const { part, toggle } = usePhoneParts();
const {
  plan,
  issues,
  selection,
  selectedFurniture,
  selectedRoom,
  selectedOpening,
  removedRoom,
  wallRefusal,
  showMeasurements,
  view,
  readonly,
} = editor;

interface Cell {
  label: string;
  /** What the plan holds, below the label. */
  fact?: string;
  part?: PhonePart;
  action?: () => void;
  pressed?: boolean;
}

const sqm = (mm2: number) => `${(mm2 / 1e6).toFixed(1).replace(".", ",")} m²`;
const pieces = computed(() => {
  const { furniture } = plan.value;
  const bad = furniture.filter((f) => issues.value.has(f.id)).length;
  if (bad) return bad === 1 ? "1 passt nicht" : `${bad} passen nicht`;
  return furniture.length ? `${furniture.length} im Plan` : "Noch keine";
});

const lists = computed<Cell[]>(() => [
  {
    label: "Räume",
    fact: sqm(plan.value.rooms.reduce((sum, r) => sum + area(r.outline), 0)),
    part: "rooms",
  },
  { label: "Möbel", fact: pieces.value, part: "furniture" },
  ...(readonly
    ? []
    : [
        view.value === "3d"
          ? ({ label: "Stil", fact: "Material", part: "look" } satisfies Cell)
          : ({ label: "Türen", fact: "Fenster", part: "openings" } satisfies Cell),
      ]),
  {
    label: "Maße",
    fact: showMeasurements.value ? "Alle an" : "Aus",
    pressed: showMeasurements.value,
    action: () => (showMeasurements.value = !showMeasurements.value),
  },
]);

const verdict = computed(() => {
  const item = selectedFurniture.value;
  return item && describePlacement(item, issues.value.get(item.id) ?? [], plan.value);
});

/** Name and size of the selected thing. */
const subject = computed(() => {
  if (selectedFurniture.value) {
    const { width, depth } = selectedFurniture.value.dimensions;
    return {
      name: selectedFurniture.value.name,
      fact: `${formatCm(mmToCm(width))} × ${formatCm(mmToCm(depth))} cm`,
    };
  }
  if (selectedRoom.value)
    return { name: selectedRoom.value.name, fact: sqm(area(selectedRoom.value.outline)) };
  if (selectedOpening.value) {
    const { width, height } = selectedOpening.value;
    return {
      name: openingLabel(selectedOpening.value),
      fact: `${formatCm(mmToCm(width))} × ${formatCm(mmToCm(height))} cm`,
    };
  }
  return undefined;
});

const actions = computed<Cell[]>(() => {
  const remove = { label: "Entfernen", action: editor.deleteSelected };
  const size: Cell = { label: "Größe", part: "size" };
  const look: Cell[] = view.value === "2d" ? [] : [{ label: "Stil", part: "look" }];
  if (selectedRoom.value)
    return readonly
      ? [{ label: "Möbel", part: "furniture" }]
      : [
          size,
          { label: "Möbel", part: "furniture" },
          ...look,
          { label: "Name", part: "name" },
          remove,
        ];
  if (readonly) return [];
  if (selectedFurniture.value)
    return [
      { label: "Drehen", action: () => editor.rotateSelected(90) },
      size,
      { label: "Farbe", part: "color" },
      ...look,
      { label: "Mehr", part: "more" },
    ];
  const opening = selectedOpening.value;
  if (!opening) return [];
  const change = (patch: Partial<typeof opening>) => () => editor.changeOpening(opening.id, patch);
  return [
    size,
    ...(opening.kind === "door"
      ? [
          {
            label: "Anschlag",
            action: change({ hinge: opening.hinge === "end" ? "start" : "end" }),
          },
          { label: "Seite", action: change({ swing: opening.swing === "out" ? "in" : "out" }) },
        ]
      : []),
    remove,
  ];
});

const cells = computed(() => (subject.value ? actions.value : lists.value));
const press = (cell: Cell) => (cell.part ? toggle(cell.part) : cell.action?.());
</script>

<template>
  <div class="phone-bar">
    <div role="status">
      <p v-if="removedRoom" class="line">
        <span>
          <strong>{{ removedRoom.name }}</strong> ist entfernt.
          <template v-if="removedRoom.left === 1">Ein Möbelstück bleibt.</template>
          <template v-else-if="removedRoom.left"
            >{{ removedRoom.left }} Möbelstücke bleiben.</template
          >
        </span>
        <Button @click="editor.undo()">Zurückholen</Button>
      </p>
    </div>
    <p v-if="wallRefusal && part !== 'size'" class="line refusal" role="alert">
      {{ RESIZE_NOTES[wallRefusal] }}
    </p>
    <div v-if="subject" class="line subject" :class="{ misfit: verdict && !verdict.fits }">
      <div class="what">
        <h2>{{ subject.name }}</h2>
        <span class="fact">{{ subject.fact }}</span>
        <p v-if="verdict" role="status">
          <strong>{{ verdict.headline }}</strong
          ><template v-if="!verdict.fits"
            >. {{ verdict.findings[0] }} {{ verdict.suggestion }}</template
          >
        </p>
      </div>
      <Button @click="selection = undefined">Fertig</Button>
    </div>
    <nav v-if="cells.length" class="cells" :aria-label="subject ? subject.name : 'Plan'">
      <button
        v-for="cell in cells"
        :key="cell.label"
        type="button"
        :aria-expanded="cell.part && part === cell.part"
        :aria-pressed="cell.pressed"
        @click="press(cell)"
      >
        {{ cell.label }}<small v-if="cell.fact">{{ cell.fact }}</small>
      </button>
    </nav>
  </div>
</template>

<style scoped>
.phone-bar {
  background: var(--paper);
  border-top: var(--rule-heavy);
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0;
  padding: 0 0 0 1rem;
  border-bottom: var(--rule-thin);
  font-size: 0.9375rem;
}
.line :deep(.akaza-button) {
  flex: none;
  align-self: stretch;
  min-height: 2.75rem;
  border: 0;
  border-left: var(--rule-thin);
}
.refusal {
  padding: 0.5rem 1rem;
  font-weight: 500;
}
.what {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.6rem;
  min-width: 0;
  padding: 0.5rem 0;
}
.what h2 {
  overflow: hidden;
  max-width: 100%;
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.what p {
  margin: 0;
  font-size: 0.875rem;
}
.what strong {
  font-weight: 600;
}
.fact {
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
/* A piece that does not fit says so in the colours of the verdict. */
.misfit {
  background: var(--ink);
  color: var(--paper);
}
.misfit p {
  flex-basis: 100%;
}
.misfit p strong {
  color: var(--yellow);
}
.cells {
  display: flex;
}
.cells button {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 2.75rem;
  min-height: 3.25rem;
  padding: 0 0.35rem;
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ink);
  background: var(--paper);
  border: 0;
  cursor: pointer;
  touch-action: manipulation;
}
.cells button + button {
  border-left: var(--rule-thin);
}
.cells button:active {
  background: var(--ground);
}
.cells button[aria-expanded="true"] {
  background: var(--yellow);
}
.cells button[aria-pressed="true"] {
  background: var(--ink);
  color: var(--paper);
}
.cells button:focus-visible {
  position: relative;
  z-index: 1;
}
.cells small {
  font-size: 0.75rem;
  font-weight: 400;
}
/* Equal cells for the lists: their facts change, the places stay. */
.cells button:has(small) {
  flex: 1 1 0;
}
@media (max-width: 350px) {
  .cells button {
    font-size: 0.8125rem;
  }
}
/* On its side a phone has width but no height: name and actions share the row. */
@media (min-width: 600px) {
  .phone-bar {
    display: flex;
    flex-wrap: wrap;
  }
  .subject {
    flex: 1 1 40%;
    border-bottom: 0;
    border-right: var(--rule-thin);
  }
  .cells {
    flex: 1 1 50%;
  }
  .phone-bar > [role="status"],
  .refusal {
    flex: 1 0 100%;
  }
}
</style>
