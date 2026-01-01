import type p5 from "p5";
import type { State } from "../state";
import { getCurrentMeasure, getCurrentTick, midi } from "../midi";
import { easeInQuint, easeOutInQuint, easeOutQuint } from "../easing";
import { fg, height, initMeasure, width } from "../const";

let graphics: p5.Graphics;

const center = 72;

type MidiTrack = (typeof midi.tracks)[number];

const mainTrackIndex = midi.tracks.findIndex(
  (track) =>
    track.name === "haru_no_umi - haru_no_umi_1_1.mid [chan 1] [chan 1]",
);
const mainTrack = midi.tracks[mainTrackIndex + 1];
const subTrack = midi.tracks[mainTrackIndex + 3];

const areaWidth = width * (1 / 4 - 1 / 32);
const areaHeight = height / 3;
const areaBaseY = height / 2 - areaHeight / 2;

const drawPianoRoll = (
  graphics: p5.Graphics,
  p: p5,
  state: State,
  track: MidiTrack,
  areaBaseX: number,
) => {
  const currentMeasure = getCurrentMeasure(state) - initMeasure;
  const page = Math.floor(currentMeasure / 2);

  const pageStart = page * 2;
  const pageEnd = pageStart + 2;
  const notesInPage = track.notes.filter((note) => {
    const startMeasure = midi.header.ticksToMeasures(note.ticks) - initMeasure;
    const endMeasure =
      midi.header.ticksToMeasures(note.ticks + note.durationTicks) -
      initMeasure;
    return endMeasure > pageStart && startMeasure < pageEnd;
  });
  const noteHeight = areaHeight / 64;
  const sideMargin = noteHeight;
  const sideBarWeight = noteHeight / 4;
  const noteLineHeight = noteHeight / 4;
  const notePadding = noteHeight / 4;
  const pageProgress = currentMeasure / 2 - page;

  graphics.strokeWeight(sideBarWeight);
  graphics.noStroke();
  graphics.fill([...fg, 64]);
  graphics.rect(areaBaseX, areaBaseY, sideBarWeight, areaHeight);
  graphics.rect(
    areaBaseX + areaWidth - sideBarWeight,
    areaBaseY,
    sideBarWeight,
    areaHeight,
  );

  const noteAreaBaseX = areaBaseX + sideBarWeight + sideMargin;
  const noteAreaWidth = areaWidth - (sideBarWeight + sideMargin) * 2;

  const shift =
    (page === 0
      ? easeInQuint(pageProgress) / 2
      : easeOutInQuint(pageProgress) - 0.5) * -16;
  const alpha = (1 - easeInQuint(Math.max(0, pageProgress * 4 - 3))) * 255;
  for (const note of notesInPage) {
    const startMeasure = midi.header.ticksToMeasures(note.ticks) - initMeasure;
    const endMeasure =
      midi.header.ticksToMeasures(note.ticks + note.durationTicks) -
      initMeasure;
    const segmentStart = Math.max(startMeasure, pageStart);
    const segmentEnd = Math.min(endMeasure, pageEnd);
    const x =
      shift +
      noteAreaBaseX +
      p.map(segmentStart - pageStart, 0, 2, 0, noteAreaWidth);
    const y = -(note.midi - center) * (noteHeight + notePadding) + p.height / 2;
    const width = p.map(segmentEnd - segmentStart, 0, 2, 0, noteAreaWidth);
    const progress = p.map(
      currentMeasure,
      segmentStart,
      segmentEnd,
      0,
      1,
      true,
    );
    graphics.noStroke();
    graphics.fill([...fg, alpha / 4]);

    const leftX = Math.max(
      areaBaseX + sideBarWeight,
      x,
    );
    const rightX = Math.min(
      noteAreaBaseX + noteAreaWidth,
      x + width,
    );
    const progressRightX = Math.min(
      noteAreaBaseX + noteAreaWidth,
      x + width * easeOutQuint(progress),
    );
    graphics.rect(
      leftX,
      y + (noteHeight - noteLineHeight) / 2,
      rightX - leftX,
      noteLineHeight,
    );
    graphics.fill([...fg, alpha]);
    graphics.rect(leftX, y, progressRightX - leftX, noteHeight);
  }
};

export const draw = import.meta.hmrify((p: p5, state: State) => {
  if (!graphics) {
    graphics = p.createGraphics(p.width, p.height);
  }
  graphics.clear();

  drawPianoRoll(graphics, p, state, mainTrack, p.width * (1 / 4) - areaWidth);
  drawPianoRoll(graphics, p, state, subTrack, p.width * (3 / 4));

  p.image(graphics, 0, 0);
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    graphics.remove();
  });
}
