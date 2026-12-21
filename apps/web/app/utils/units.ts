/** Formats millimetres for German display (decimal comma): metres with two decimals from 1 m upwards, otherwise centimetres. */
export function formatLength(mm: number): string {
  const abs = Math.abs(mm);
  return abs >= 1000
    ? `${(mm / 1000).toFixed(2).replace(".", ",")} m`
    : `${Math.round(mm / 10)} cm`;
}

export const cmToMm = (cm: number) => Math.round(cm * 10);
export const mmToCm = (mm: number) => mm / 10;
