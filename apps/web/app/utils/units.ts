/** Formats millimetres for German display (decimal comma): metres with two decimals from 1 m upwards, otherwise centimetres. */
export function formatLength(mm: number): string {
  const abs = Math.abs(mm);
  return abs >= 1000
    ? `${(mm / 1000).toFixed(2).replace(".", ",")} m`
    : `${Math.round(mm / 10)} cm`;
}

export const cmToMm = (cm: number) => Math.round(cm * 10);
export const mmToCm = (mm: number) => mm / 10;

/** Centimetres as people write them: with a decimal comma, empty when there is no value. */
export const formatCm = (cm: number | null) => (cm === null ? "" : String(cm).replace(".", ","));

/**
 * Reads typed centimetres to the millimetre, with comma or point and an optional "cm";
 * null when it is no number.
 */
export function parseCm(text: string): number | null {
  const number = /^(\d+(?:[.,]\d+)?)\s*(?:cm)?$/i.exec(text.trim())?.[1];
  return number === undefined ? null : Math.round(Number(number.replace(",", ".")) * 10) / 10;
}
