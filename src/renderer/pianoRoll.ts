import type p5 from "p5";
import type { State } from "../state";
import { getCurrentMeasure, getCurrentTick, midi } from "../midi";
import { easeInQuint, easeOutInQuint, easeOutQuint } from "../easing";
import { fg } from "../const";

let graphics: p5.Graphics;

const mainTrackIndex = midi.tracks.findIndex(
  (track) =>
    track.name === "haru_no_umi - haru_no_umi_1_1.mid [chan 1] [chan 1]",
);
const mainTrack = midi.tracks[mainTrackIndex];
const subTrack = midi.tracks[mainTrackIndex + 2];

const center = 67;

type MidiTrack = (typeof midi.tracks)[number];

const drawPianoRoll = (
  graphics: p5.Graphics,
  p: p5,
  state: State,
  track: MidiTrack,
  areaBaseX: number,
) => {
  const page = Math.floor(getCurrentMeasure(state) / 2);

  const notesInPage = track.notes.filter(
    (note) => Math.floor(midi.header.ticksToMeasures(note.ticks) / 2) === page,
  );
  const areaWidth = p.width * (1 / 4 - 1 / 32);
  const areaHeight = p.height / 3;
  const noteHeight = areaHeight / 64;
  const noteLineHeight = noteHeight / 4;
  const notePadding = noteHeight / 4;
  const pageProgress = getCurrentMeasure(state) / 2 - page;
  const shift =
    (page === 0
      ? easeInQuint(pageProgress) / 2
      : easeOutInQuint(pageProgress) - 0.5) * -16;
  const alpha = (1 - easeInQuint(Math.max(0, pageProgress * 4 - 3))) * 255;
  for (const note of notesInPage) {
    const x =
      shift +
      areaBaseX +
      p.map(midi.header.ticksToMeasures(note.ticks) % 2, 0, 2, 0, areaWidth);
    const y = -(note.midi - center) * (noteHeight + notePadding) + p.height / 2;
    const width = p.map(
      midi.header.ticksToMeasures(note.ticks + note.durationTicks) -
        midi.header.ticksToMeasures(note.ticks),
      0,
      2,
      0,
      areaWidth,
    );
    const progress = p.map(
      getCurrentTick(state),
      note.ticks,
      note.ticks + note.durationTicks,
      0,
      1,
      true,
    );
    graphics.noStroke();
    graphics.fill([...fg, alpha / 4]);
    graphics.rect(
      x,
      y + (noteHeight - noteLineHeight) / 2,
      width,
      noteLineHeight,
    );
    graphics.fill([...fg, alpha]);
    graphics.rect(x, y, width * easeOutQuint(progress), noteHeight);
  }
};

export const draw = import.meta.hmrify((p: p5, state: State) => {
  if (!graphics) {
    graphics = p.createGraphics(p.width, p.height);
  }
  graphics.clear();

  drawPianoRoll(graphics, p, state, mainTrack, p.width * (3 / 4));
  drawPianoRoll(graphics, p, state, subTrack, p.width * (1 / 32));

  p.image(graphics, 0, 0);
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    graphics.remove();
  });
}
