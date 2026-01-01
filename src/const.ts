import { midi } from "./midi";

export const width = 1920;
export const height = 1080;

export const bg = [255, 250, 240] as [number, number, number];
export const fg = [240, 131, 0] as [number, number, number];

export const frameRate = 60;
export const dotUnit = 2;

export const initMeasure = 1;

export const songLength = midi.header.ticksToSeconds(
  Math.max(
    ...midi.tracks.flatMap((track) =>
      track.notes.map((note) => note.ticks + note.durationTicks),
    ),
  ) +
    midi.header.ppq * 8,
);

export const barHeight = 240;
export const statusHeight = 64;
