<script setup lang="ts">
import type { Tool } from "~/composables/usePlanEditor";

const editor = useEditor();
const { tool, scan } = editor;
const { underlay, measure } = scan;
const api = useApi();

// --- choosing a file: photo, scan or PDF ------------------------------------------------------
const input = ref<HTMLInputElement>();
const source = shallowRef<ScanSource>();
const page = ref(1);
const turns = ref(0);
const previewUrl = ref<string>();
const busy = ref<"reading" | "uploading">();
const error = ref<string>();
let rendered: HTMLCanvasElement | undefined;
watch([source, busy], () => (scan.pending.value = !!source.value || busy.value === "reading"));

watch(scan.uploadRequests, () => input.value?.click(), { flush: "sync" });

const fileErrors: Record<string, string> = {
  unreadable:
    "Diese Datei kann der Browser nicht lesen. Nimm ein Foto (JPG, PNG, WebP), einen Scan oder ein PDF.",
  "empty-pdf": "Das PDF hat keine Seiten.",
};

async function choose(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  (event.target as HTMLInputElement).value = "";
  if (!file) return;
  cancel();
  busy.value = "reading";
  try {
    source.value = await openScanFile(file);
    page.value = 1;
    turns.value = 0;
    await renderPage();
  } catch (e) {
    source.value = undefined;
    error.value = fileErrors[(e as Error).message] ?? fileErrors.unreadable;
  } finally {
    busy.value = undefined;
  }
}

async function renderPage() {
  if (!source.value) return;
  rendered = await source.value.render(page.value, MAX_SCAN_PX);
  await showPreview();
}

async function showPreview() {
  if (!rendered) return;
  const canvas = rotateCanvas(rendered, turns.value);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.7));
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = blob ? URL.createObjectURL(blob) : undefined;
}

async function turnPage(delta: number) {
  page.value = Math.min(source.value!.pages, Math.max(1, page.value + delta));
  busy.value = "reading";
  try {
    await renderPage();
  } finally {
    busy.value = undefined;
  }
}

function rotate() {
  turns.value = (turns.value + 1) % 4;
  void showPreview();
}

function cancel() {
  source.value?.close();
  source.value = undefined;
  rendered = undefined;
  error.value = undefined;
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = undefined;
}
onBeforeUnmount(cancel);

async function confirm() {
  if (!rendered || !source.value) return;
  busy.value = "uploading";
  error.value = undefined;
  try {
    const canvas = rotateCanvas(rendered, turns.value);
    const blob = await encodeScan(canvas, source.value.lineDrawing);
    const { id } = await api.uploadPlanImage(editor.project.id, blob);
    editor.placeUnderlay({ imageId: id, width: canvas.width, height: canvas.height });
    measure.value = [];
    cancel();
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    error.value =
      status === 413
        ? "Der Grundriss ist zu groß zum Hochladen. Versuch ein kleineres Bild."
        : "Hochladen hat nicht geklappt. Versuch es noch einmal.";
  } finally {
    busy.value = undefined;
  }
}

// --- measuring the scale ------------------------------------------------------------------------
const lengthCm = ref<number | null>(null);
const lengthError = ref<string>();
const lengthField = ref<HTMLElement>();
const measured = computed(() => tool.value === "measure" && measure.value.length === 2);

watch(measured, (ready) => {
  lengthError.value = undefined;
  if (!ready) return;
  // After the click that set the second point: its mousedown would take the focus back.
  setTimeout(() => lengthField.value?.querySelector("input")?.focus(), 0);
});

function setScale() {
  const [a, b] = measure.value;
  if (!a || !b) return;
  if (lengthCm.value === null || !(lengthCm.value > 0))
    return (lengthError.value = "Gib die echte Länge der Strecke in Zentimetern ein.");
  editor.calibrate(a, b, cmToMm(lengthCm.value));
  measure.value = [];
  lengthCm.value = null;
  editor.fitView();
  // The next step: recognise the rooms on the measured plan.
  tool.value = "detect";
}

// --- tools and display ---------------------------------------------------------------------------
const toggle = (t: Tool) => (tool.value = tool.value === t ? "select" : t);
const opacityPercent = computed({
  get: () => Math.round(scan.opacity.value * 100),
  set: (v) => (scan.opacity.value = Math.min(1, Math.max(0.1, v / 100))),
});
</script>

<template>
  <div class="scan">
    <input ref="input" type="file" accept="image/*,application/pdf,.pdf" hidden @change="choose" />

    <!-- Step 1: choose a file and confirm it is the right page, the right way up. -->
    <template v-if="source || busy === 'reading'">
      <figure class="preview">
        <img v-if="previewUrl" :src="previewUrl" alt="Vorschau des Grundrisses" />
        <figcaption v-if="busy === 'reading'" class="meta">Grundriss wird gelesen …</figcaption>
        <figcaption v-else-if="source" class="meta">{{ source.name }}</figcaption>
      </figure>
      <p class="question">Ist das der richtige Grundriss, richtig herum?</p>
      <div class="strip">
        <template v-if="source && source.pages > 1">
          <Button :disabled="page <= 1 || !!busy" @click="turnPage(-1)">Vorherige Seite</Button>
          <Button :disabled="page >= source.pages || !!busy" @click="turnPage(1)"
            >Nächste Seite</Button
          >
        </template>
        <Button :disabled="!!busy" @click="rotate">Drehen 90°</Button>
      </div>
      <p v-if="source && source.pages > 1" class="meta">Seite {{ page }} von {{ source.pages }}</p>
      <div class="strip">
        <Button class="primary" :disabled="!!busy" @click="confirm">
          {{ busy === "uploading" ? "Wird hochgeladen …" : "Als Vorlage nehmen" }}
        </Button>
        <Button :disabled="busy === 'uploading'" @click="cancel">Abbrechen</Button>
      </div>
    </template>

    <template v-else-if="!underlay">
      <p class="empty">
        Lade ein Foto, einen Scan oder ein PDF deines Grundrisses hoch. Du misst eine Strecke, deren
        Länge du kennst, dann erkennt zuhause die Räume oder du zeichnest sie nach.
      </p>
      <Button class="ink" @click="input?.click()">Grundriss hochladen</Button>
    </template>

    <!-- Step 2 onwards: the template is on the plan. -->
    <template v-else>
      <p class="state">
        <strong>{{
          underlay.calibrated ? "Maßstab gemessen" : "Maßstab noch nicht gemessen"
        }}</strong>
        <span v-if="!underlay.calibrated" class="meta">
          Bis dahin ist die Größe der Vorlage nur geschätzt.
        </span>
        <span v-if="scan.imageState.value === 'error'" class="meta">
          Das Bild der Vorlage konnte nicht geladen werden.
        </span>
      </p>
      <div class="strip tools" role="group" aria-label="Vorlage bearbeiten">
        <Button :aria-pressed="tool === 'measure'" @click="toggle('measure')">
          {{ underlay.calibrated ? "Neu messen" : "Maßstab messen" }}
        </Button>
        <Button
          :aria-pressed="tool === 'detect'"
          :disabled="!underlay.calibrated || scan.imageState.value !== 'ready'"
          :title="underlay.calibrated ? undefined : 'Erst den Maßstab messen'"
          @click="toggle('detect')"
          >Räume erkennen</Button
        >
        <Button :aria-pressed="tool === 'align'" @click="toggle('align')">Verschieben</Button>
      </div>

      <form v-if="measured" class="length" novalidate @submit.prevent="setScale">
        <div ref="lengthField">
          <Field label="Echte Länge der Strecke (cm)">
            <NumberField
              v-model="lengthCm"
              :min="1"
              :step="1"
              aria-label="Echte Länge der Strecke in Zentimetern"
              :invalid="!!lengthError"
            />
          </Field>
        </div>
        <p v-if="lengthError" class="error" role="alert">{{ lengthError }}</p>
        <Button type="submit" class="primary">Maßstab setzen</Button>
      </form>

      <div class="display-settings">
        <Checkbox v-model="scan.visible.value" label="Vorlage zeigen" />
        <Field label="Deckkraft" class="opacity">
          <Slider
            v-model="opacityPercent"
            :min="10"
            :max="100"
            :step="5"
            :disabled="!scan.visible.value"
            aria-label="Deckkraft der Vorlage in Prozent"
            :get-value-label="(v: number) => `${v} %`"
          />
        </Field>
      </div>

      <div class="strip">
        <Button @click="input?.click()">Andere Vorlage</Button>
        <Button @click="editor.removeUnderlay()">Vorlage entfernen</Button>
      </div>
    </template>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.scan {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.preview {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}
.preview img {
  display: block;
  width: 100%;
  max-height: 16rem;
  object-fit: contain;
  background: var(--paper);
  border: var(--rule-thin);
}
.question {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
}
.state {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  margin: 0;
  font-size: 0.9375rem;
}
.meta {
  margin: 0;
  font-size: 0.875rem;
  color: var(--ink-soft);
  overflow-wrap: anywhere;
}
.empty {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--ink-soft);
  max-width: 40ch;
}
.strip {
  display: flex;
  flex-wrap: wrap;
}
.strip :deep(.akaza-button) {
  flex: 1 0 auto;
  margin: 0 -1px -1px 0;
}
/* The scan tools are tools: the active one fills yellow, like the toolbar's. */
.tools :deep(.akaza-button[aria-pressed="true"]) {
  background: var(--yellow);
}
.length {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.875rem 1rem;
  border: var(--rule-heavy);
}
.length :deep(.akaza-field) {
  width: 100%;
}
.display-settings {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.error {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 500;
  border: 2px solid var(--ink);
  padding: 0.5rem 0.6rem;
}
</style>
