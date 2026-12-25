import {
  analyseScan,
  luminance,
  planToUnderlay,
  recogniseRoom,
  underlayToPlan,
  type Plan,
  type Point,
  type Recognition,
  type ScanAnalysis,
  type Underlay,
} from "@zuhause/core";
import type { Ref } from "vue";

export type RecogniseResult =
  | Extract<Recognition, { ok: true }>
  | { ok: false; reason: Extract<Recognition, { ok: false }>["reason"] | "outside" | "failed" };

/**
 * The floor plan image under a project's plan: loads it from the API, keeps how it is shown
 * (per project, in this browser), and recognises rooms on it.
 */
export function useScan(
  projectId: string,
  plan: Readonly<Ref<Plan>>,
  loadPlanImage: (imageId: string) => Promise<Blob>,
) {
  const underlay = computed(() => plan.value.underlay);

  // --- the image ------------------------------------------------------------------------
  const imageUrl = ref<string>();
  const imageState = ref<"none" | "loading" | "ready" | "error">("none");
  let blob: Blob | undefined;
  let loadedId: string | undefined;

  async function loadImage(imageId: string | undefined) {
    if (imageId === loadedId) return;
    loadedId = imageId;
    if (imageUrl.value) URL.revokeObjectURL(imageUrl.value);
    imageUrl.value = undefined;
    blob = undefined;
    if (!imageId) return (imageState.value = "none");
    imageState.value = "loading";
    try {
      const fetched = await loadPlanImage(imageId);
      if (loadedId !== imageId) return;
      blob = fetched;
      imageUrl.value = URL.createObjectURL(fetched);
      imageState.value = "ready";
    } catch {
      if (loadedId === imageId) imageState.value = "error";
    }
  }
  watch(() => underlay.value?.imageId, loadImage, { immediate: true });
  onBeforeUnmount(() => imageUrl.value && URL.revokeObjectURL(imageUrl.value));

  // --- how it is shown ------------------------------------------------------------------
  const storageKey = `zuhause:underlay:${projectId}`;
  const stored = (() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? "{}") as {
        visible?: boolean;
        opacity?: number;
      };
    } catch {
      return {};
    }
  })();
  const visible = ref(stored.visible ?? true);
  /** 0.1–1. Half-strength by default, so drawn rooms stay the clearest thing on the plan. */
  const opacity = ref(stored.opacity ?? 0.6);
  watch([visible, opacity], () =>
    localStorage.setItem(
      storageKey,
      JSON.stringify({ visible: visible.value, opacity: opacity.value }),
    ),
  );

  // --- recognition ----------------------------------------------------------------------
  let analysis: { key: string; scan: ScanAnalysis; factor: number } | undefined;
  const analysing = ref(false);

  async function prepare(u: Underlay) {
    const key = `${u.imageId}:${u.mmPerPx}`;
    if (analysis?.key === key) return analysis;
    if (!blob) throw new Error("image not loaded");
    analysing.value = true;
    try {
      const pixels = await scanPixels(blob);
      // Let the "wird ausgewertet" note paint before the synchronous work starts.
      await new Promise((r) => setTimeout(r, 30));
      const gray = luminance(pixels.rgba);
      const scan = analyseScan(gray, pixels.width, pixels.height, u.mmPerPx / pixels.factor);
      analysis = { key, scan, factor: pixels.factor };
      return analysis;
    } finally {
      analysing.value = false;
    }
  }

  /** The room drawn on the scan around a plan point (mm), as a plan outline in whole mm. */
  async function recognise(world: Point): Promise<RecogniseResult> {
    const u = underlay.value;
    if (!u) return { ok: false, reason: "outside" };
    const px = planToUnderlay(u, world);
    if (px.x < 0 || px.y < 0 || px.x >= u.width || px.y >= u.height)
      return { ok: false, reason: "outside" };
    let prepared: Awaited<ReturnType<typeof prepare>>;
    try {
      prepared = await prepare(u);
    } catch {
      return { ok: false, reason: "failed" };
    }
    const { scan, factor } = prepared;
    const result = recogniseRoom(scan, { x: px.x * factor, y: px.y * factor });
    if (!result.ok) return result;
    const outline = result.outline.map((p) => {
      const q = underlayToPlan(u, { x: p.x / factor, y: p.y / factor });
      return { x: Math.round(q.x), y: Math.round(q.y) };
    });
    return { ...result, outline };
  }

  // --- measuring and recognising on the canvas ------------------------------------------------
  /** Points picked with the measure tool, in image pixels so they ride along with the image. */
  const measure = ref<Point[]>([]);
  /** Outcome of the last recognition, shown with the tool's hint. */
  const note = ref<string>();
  /** Bumped by "Grundriss hochladen" outside the panel; the panel opens its file picker. */
  const uploadRequests = ref(0);
  /** A chosen file is waiting for confirmation in the panel. */
  const pending = ref(false);

  return {
    underlay,
    imageUrl,
    imageState,
    visible,
    opacity,
    analysing,
    recognise,
    measure,
    note,
    uploadRequests,
    pending,
  };
}
