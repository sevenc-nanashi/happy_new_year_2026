import { Note } from "@tonejs/midi/dist/Note";
import type p5 from "p5";
import { fg, frameRate } from "../const.ts";
import { easeOutQuint, lerp } from "../easing";
import midi from "../assets/main.mid?mid";
import type { State } from "../state";
import { cymbal, drumDefinition } from "../drum.ts";
import {
  ExhaustiveError,
  lcm,
  rationalize,
  saturate,
  useRendererContext,
} from "../utils.ts";
import { match, P } from "ts-pattern";

const subDrum = midi.tracks.find((track) => track.name === "RVK-808")!;

type SliceType =
  | "1/1"
  | "1/2"
  | "2/2"
  | "1/3"
  | "2/3"
  | "3/3"
  | "1/4"
  | "2/4"
  | "3/4"
  | "4/4";
type DrumLayout = {
  betweenBarsWidth: number;
  beatGridWeight: number;
  dotUnit: number;
  cymbalWidth: number;
  xShiftPerBeat: number;
  cellWidth: number;
  cellHeight: number;
  cellMargin: number;
  cellBaseX: number;
  drumVisualizerHeight: number;
  drawRects: Record<
    SliceType,
    { x: number; y: number; width: number; height: number }
  >;
};
const createDrumLayout = (
  betweenBarsWidth: number,
  dotUnit: number,
): DrumLayout => {
  const dividePadding = dotUnit;
  const cymbalWidth = dotUnit * 8;
  const beatGridWeight = dotUnit;
  const cellMargin = dotUnit * 2;
  const xShiftPerBeat =
    (betweenBarsWidth - beatGridWeight * 2 + beatGridWeight) / 8;
  const cellBaseX = beatGridWeight + cellMargin;
  const cellWidth = xShiftPerBeat - beatGridWeight - cellMargin * 2;
  const cellHeight = cellWidth;
  const drumVisualizerHeight = cellHeight + dotUnit * 2;
  const drawRects = {
    "1/1": {
      x: -dotUnit,
      y: -dotUnit,
      width: dotUnit + cellWidth + dotUnit,
      height: dotUnit + cellHeight + dotUnit,
    },
    "1/2": {
      x: -dotUnit,
      y: -dotUnit,
      width: dotUnit + cellWidth / 2 - dividePadding / 2,
      height: cellHeight + dotUnit * 2,
    },
    "2/2": {
      x: cellWidth / 2 + dividePadding / 2,
      y: -dotUnit,
      width: dividePadding / 2 + cellWidth / 2 + dotUnit,
      height: cellHeight + dotUnit * 2,
    },
    "1/3": {
      x: -dotUnit,
      y: -dotUnit,
      width: dotUnit + cellWidth / 3 - dividePadding / 2,
      height: cellHeight + dotUnit * 2,
    },
    "2/3": {
      x: cellWidth / 3 + dividePadding / 2,
      y: -dotUnit,
      width: cellWidth / 3 - dividePadding,
      height: cellHeight + dotUnit * 2,
    },
    "3/3": {
      x: (cellWidth * 2) / 3 + dividePadding / 2,
      y: -dotUnit,
      width: cellWidth / 3 - dividePadding / 2 + dotUnit,
      height: cellHeight + dotUnit * 2,
    },
    "1/4": {
      x: -dotUnit,
      y: -dotUnit,
      width: dotUnit + cellWidth / 2 - dividePadding / 2,
      height: dotUnit + cellHeight / 2 - dividePadding / 2,
    },
    "2/4": {
      x: cellWidth / 2 + dividePadding / 2,
      y: -dotUnit,
      width: dividePadding / 2 + cellWidth / 2 + dotUnit,
      height: dotUnit + cellHeight / 2 - dividePadding / 2,
    },
    "3/4": {
      x: -dotUnit,
      y: cellHeight / 2 + dividePadding / 2,
      width: dotUnit + cellWidth / 2 - dividePadding / 2,
      height: dividePadding / 2 + cellHeight / 2 + dotUnit,
    },
    "4/4": {
      x: cellWidth / 2 + dividePadding / 2,
      y: cellHeight / 2 + dividePadding / 2,
      width: dividePadding / 2 + cellWidth / 2 + dotUnit,
      height: dividePadding / 2 + cellHeight / 2 + dotUnit,
    },
  } satisfies Record<
    SliceType,
    { x: number; y: number; width: number; height: number }
  >;
  return {
    betweenBarsWidth,
    beatGridWeight: beatGridWeight,
    dotUnit,
    cymbalWidth,
    xShiftPerBeat: xShiftPerBeat,
    cellWidth,
    cellHeight,
    cellMargin,
    cellBaseX,
    drumVisualizerHeight,
    drawRects,
  };
};
export const drumVisualizer = (
  graphics: p5,
  tempGraphics: p5.Graphics,
  state: State,
  betweenBarsWidth: number,
  dotUnit: number,
) => {
  const layout = createDrumLayout(betweenBarsWidth, dotUnit);
  graphics.noStroke();
  graphics.translate(0, layout.drumVisualizerHeight);

  drawBeatGrid(state, graphics, layout);

  drawCymbal(state, graphics, layout);

  const drums = collectDrums(state, 2);
  const flatDrums = flattenDrums(drums);
  const groupedDrums = groupedDrumsByType(flatDrums);

  for (const [note, noteType] of groupedDrums) {
    if (note.ticks > state.currentTick) {
      continue;
    }

    const numBeats = getNumBeats(note.ticks);
    const measure = midi.header.ticksToMeasures(note.ticks);
    const measureDivision =
      Math.floor((measure % 1) * numBeats + 0.00001) + (8 - numBeats);
    const sliceType = getSliceType(note, flatDrums);
    const x = layout.cellBaseX + measureDivision * layout.xShiftPerBeat;
    let y = -layout.cellHeight;
    let alpha = 255;
    const lastMeasureWindow = 1 / 16;
    if (measure < Math.floor(state.currentMeasure) - 1) {
      continue;
    } else if (measure < Math.floor(state.currentMeasure)) {
      const progress =
        (state.currentMeasure - Math.floor(state.currentMeasure)) /
        lastMeasureWindow;
      if (progress >= 1) {
        continue;
      }
      alpha = 255 * (1 - easeOutQuint(progress));
    }
    let saturation = 0.5 - (alpha / 255) * 0.5;
    if (sliceType !== "1/1") {
      saturation += 0.5;
      saturation = Math.min(saturation, 1);
    }
    using _context = useRendererContext(tempGraphics);
    tempGraphics.clear();
    tempGraphics.noStroke();
    tempGraphics.noSmooth();
    tempGraphics.noFill();
    tempGraphics.translate(layout.dotUnit, layout.dotUnit);
    // tempGraphics.background(128);
    if (!(sliceType in layout.drawRects)) {
      throw new Error(`unhandled slice: ${sliceType}`);
    }
    drawDrumUnit(
      tempGraphics,
      state,
      noteType,
      measure,
      fg,
      saturation,
      alpha,
      layout,
    );
    graphics.image(
      tempGraphics,
      x + layout.drawRects[sliceType].x,
      y + layout.drawRects[sliceType].y,
      layout.drawRects[sliceType].width,
      layout.drawRects[sliceType].height,
      layout.drawRects[sliceType].x + layout.dotUnit,
      layout.drawRects[sliceType].y + layout.dotUnit,
      layout.drawRects[sliceType].width,
      layout.drawRects[sliceType].height,
    );
  }
};
type DrumCollection = {
  shootingStar: Note | undefined;
  claps: Note[];
  kicks: Note[];
  snares: Note[];
  hihats: Note[];
  openHihats: Note[];
};
type DrumType = "kick" | "snare" | "clap" | "hihat" | "openHihat" | "star";
type CellType = "star+kick" | "kick+snare" | "kick+clap" | DrumType;

type GroupedDrum = [Note, DrumType];
type DrumCell = [Note, CellType];
export function collectDrums(state: State, prevExpand: number): DrumCollection {
  let shootingStar: Note | undefined;
  const kicks: Note[] = [];
  const snares: Note[] = [];
  const hihats: Note[] = [];
  const openHihats: Note[] = [];
  const claps: Note[] = [];

  const currentMeasure = state.currentMeasure;
  const startMeasure = Math.max(0, Math.floor(currentMeasure) - prevExpand);
  const endMeasure = Math.floor(currentMeasure) + 1;
  for (const [track, definition] of drumDefinition) {
    for (const note of track.notes) {
      const measure = midi.header.ticksToMeasures(note.ticks);
      if (measure >= startMeasure && measure < endMeasure) {
        if (note.midi === definition.kick) {
          kicks.push(note);
        } else if (note.midi === definition.snare) {
          snares.push(note);
        } else if (note.midi === definition.hihat) {
          hihats.push(note);
        } else if (note.midi === definition.openHihat) {
          openHihats.push(note);
        } else if (note.midi === definition.clap) {
          claps.push(note);
        } else if (note.midi === definition.star) {
          shootingStar = note;
        }
      }
    }
  }
  return {
    shootingStar,
    claps,
    kicks,
    snares,
    hihats,
    openHihats,
  };
}

export function drawBeatGrid(state: State, graphics: p5, layout: DrumLayout) {
  const currentTimeSignature = midi.header.timeSignatures.findLast(
    (v) => v.ticks <= state.currentTick,
  )!;
  const beats =
    (currentTimeSignature.timeSignature[0] /
      currentTimeSignature.timeSignature[1]) *
    8;
  for (let i = 0; i <= 8; i++) {
    graphics.fill(...fg, i % beats === 0 ? 255 : i > beats ? 64 : 128);
    let heightLevel = 0.5;
    if (i % 2 === 1) {
      heightLevel *= 0.5;
    }
    if (i % beats === 0) {
      heightLevel = 1;
    } else if (i > beats) {
      heightLevel *= 0.75;
    }
    const height = layout.drumVisualizerHeight * heightLevel;
    const x = layout.xShiftPerBeat * i;
    graphics.rect(x, -height, layout.beatGridWeight, height);
  }
}

export function drawCymbal(state: State, graphics: p5, layout: DrumLayout) {
  const lastCymbal = [
    subDrum.notes.findLast(
      (note) => note.ticks <= state.currentTick && note.midi === 50,
    ),
    cymbal.notes.findLast((note) => note.ticks <= state.currentTick),
  ]
    .filter((note) => note !== undefined)
    .toSorted((a, b) => a!.ticks - b!.ticks)
    .at(-1)!;
  if (lastCymbal) {
    const cymbalTime = midi.header.ticksToSeconds(lastCymbal.ticks);
    const currentTime = state.currentFrame / frameRate;
    graphics.fill(
      ...fg,
      Math.max(0, 255 - (255 * (currentTime - cymbalTime)) / 1),
    );
    const widthFactor = lastCymbal.midi === 49 ? 1 : 0.5;
    graphics.rect(
      -layout.cymbalWidth * widthFactor,
      -layout.drumVisualizerHeight,
      layout.cymbalWidth * widthFactor,
      layout.drumVisualizerHeight,
    );
    graphics.rect(
      layout.betweenBarsWidth,
      -layout.drumVisualizerHeight,
      layout.cymbalWidth * widthFactor,
      layout.drumVisualizerHeight,
    );
  }
}

export function drawDrumUnit(
  tempGraphics: p5.Graphics,
  state: State,
  cellType: CellType,
  measure: number,
  color:
    | readonly [number, number, number]
    | readonly [
        readonly [number, number, number],
        readonly [number, number, number],
      ],
  saturation: number,
  alpha: number,
  layout: DrumLayout,
) {
  const stepsPerMeasure = 16;
  const progress = Math.min(
    (state.currentMeasure - measure) * stepsPerMeasure,
    1,
  );
  const dotUnit = layout.dotUnit;
  const cellWidth = layout.cellWidth;
  const cellHeight = layout.cellHeight;
  const borderThickness = dotUnit;
  const cellInset = dotUnit * 2;
  const cellInnerWidth = cellWidth - cellInset * 2;
  const cellInnerHeight = cellHeight - cellInset * 2;
  const segmentGap = dotUnit;
  const tripleSegmentHeight = (cellInnerHeight - segmentGap * 2) / 3;
  const doubleSegmentHeight = (cellInnerHeight - segmentGap) / 2;
  const tripleSegmentWidth = (cellInnerWidth - segmentGap * 2) / 3;
  const doubleSegmentWidth = (cellInnerWidth - segmentGap) / 2;
  const starWidth = dotUnit * 4;
  const starInsetX = (cellWidth - starWidth) / 2;
  const starTopInset = dotUnit * 2;
  const starBottomInset = dotUnit * 4;
  const starGap = dotUnit;
  const starHeight = cellHeight - (starTopInset + starBottomInset + starGap);
  const starBaseHeight = dotUnit * 2;
  const starBaseY = cellHeight - starBottomInset;
  const starKickBarWidth = (cellWidth - cellInset * 2 - starWidth - starGap * 2) / 2;
  const starKickBarLeftX = cellInset;
  const starKickBarRightX = cellWidth - cellInset - starKickBarWidth;
  const starKickBarTop = cellInset;
  const starKickBarHeight = cellInnerHeight;
  let borderColor: [number, number, number, number];
  let mainColor: [number, number, number, number];
  if (color.length === 3) {
    borderColor = [
      ...saturate(color, lerp(0.5, 0.7, saturation)),
      alpha * progress,
    ] as [number, number, number, number];
    mainColor = [
      ...saturate(color, saturation * 0.1 + 0.9),
      alpha * progress,
    ] as [number, number, number, number];
  } else {
    borderColor = [...color[0], alpha * progress] as [
      number,
      number,
      number,
      number,
    ];
    mainColor = [...color[1], alpha * progress] as [
      number,
      number,
      number,
      number,
    ];
  }
  tempGraphics.fill(...mainColor);
  switch (cellType) {
    case "star+kick": {
      tempGraphics.rect(
        starInsetX,
        starTopInset + starHeight * (1 - progress),
        starWidth,
        starHeight * progress,
      );
      tempGraphics.rect(starInsetX, starBaseY, starWidth, starBaseHeight);
      tempGraphics.rect(
        starKickBarLeftX,
        starKickBarTop + starKickBarHeight * (1 - progress),
        starKickBarWidth,
        starKickBarHeight * progress,
      );
      tempGraphics.rect(
        starKickBarRightX,
        starKickBarTop + starKickBarHeight * (1 - progress),
        starKickBarWidth,
        starKickBarHeight * progress,
      );
      break;
    }
    case "star": {
      tempGraphics.rect(
        starInsetX,
        starTopInset + starHeight * (1 - progress),
        starWidth,
        starHeight * progress,
      );
      tempGraphics.rect(starInsetX, starBaseY, starWidth, starBaseHeight);
      break;
    }
    case "kick": {
      tempGraphics.rect(
        cellInset,
        cellInset + cellInnerHeight * (1 - progress),
        cellInnerWidth,
        cellInnerHeight * progress,
      );
      break;
    }
    case "kick+snare": {
      tempGraphics.rect(
        cellInset,
        cellInset,
        cellInnerWidth * progress,
        tripleSegmentHeight,
      );
      tempGraphics.rect(
        cellInset + (cellInnerWidth / 2) * (1 - progress),
        cellInset + tripleSegmentHeight + segmentGap,
        (cellInnerWidth / 2) * progress,
        tripleSegmentHeight,
      );
      tempGraphics.rect(
        cellInset + cellInnerWidth / 2,
        cellInset + tripleSegmentHeight + segmentGap,
        (cellInnerWidth / 2) * progress,
        tripleSegmentHeight,
      );
      tempGraphics.rect(
        cellInset + cellInnerWidth * (1 - progress),
        cellInset + tripleSegmentHeight * 2 + segmentGap * 2,
        cellInnerWidth * progress,
        tripleSegmentHeight,
      );
      break;
    }
    case "snare": {
      tempGraphics.rect(
        cellInset,
        cellInset,
        cellInnerWidth * progress,
        doubleSegmentHeight,
      );
      tempGraphics.rect(
        cellInset + cellInnerWidth * (1 - progress),
        cellInset + doubleSegmentHeight + segmentGap,
        cellInnerWidth * progress,
        doubleSegmentHeight,
      );
      break;
    }
    case "kick+clap": {
      tempGraphics.rect(
        cellInset,
        cellInset,
        tripleSegmentWidth,
        cellInnerHeight * progress,
      );
      tempGraphics.rect(
        cellInset + tripleSegmentWidth + segmentGap,
        cellInset + (cellInnerHeight / 2) * (1 - progress),
        tripleSegmentWidth,
        (cellInnerHeight / 2) * progress,
      );
      tempGraphics.rect(
        cellInset + tripleSegmentWidth + segmentGap,
        cellInset + cellInnerHeight / 2,
        tripleSegmentWidth,
        (cellInnerHeight / 2) * progress,
      );
      tempGraphics.rect(
        cellInset + tripleSegmentWidth * 2 + segmentGap * 2,
        cellInset + cellInnerHeight * (1 - progress),
        tripleSegmentWidth,
        cellInnerHeight * progress,
      );

      break;
    }
    case "clap": {
      tempGraphics.rect(
        cellInset,
        cellInset,
        doubleSegmentWidth,
        cellInnerHeight * progress,
      );
      tempGraphics.rect(
        cellInset + doubleSegmentWidth + segmentGap,
        cellInset + cellInnerHeight * (1 - progress),
        doubleSegmentWidth,
        cellInnerHeight * progress,
      );
      break;
    }
    case "hihat": {
      tempGraphics.fill(...borderColor);
      tempGraphics.rect(0, 0, cellWidth, borderThickness);
      tempGraphics.rect(0, 0, borderThickness, cellHeight);
      tempGraphics.rect(
        cellWidth - borderThickness,
        0,
        borderThickness,
        cellHeight,
      );
      tempGraphics.rect(
        0,
        cellHeight - borderThickness,
        cellWidth,
        borderThickness,
      );
      break;
    }
    case "openHihat": {
      tempGraphics.fill(...borderColor);
      const partWidth = (cellWidth - borderThickness) / 2;
      const partHeight = (cellHeight - borderThickness) / 2;
      tempGraphics.rect(0, 0, partWidth * progress, borderThickness);
      tempGraphics.rect(0, 0, borderThickness, partHeight * progress);
      tempGraphics.rect(
        0,
        cellHeight - partHeight * progress,
        borderThickness,
        partHeight * progress,
      );
      tempGraphics.rect(
        0,
        cellHeight - borderThickness,
        partWidth * progress,
        borderThickness,
      );
      tempGraphics.rect(
        cellWidth - partWidth * progress,
        0,
        partWidth * progress,
        borderThickness,
      );
      tempGraphics.rect(
        cellWidth - borderThickness,
        0,
        borderThickness,
        partHeight * progress,
      );
      tempGraphics.rect(
        cellWidth - partWidth,
        cellHeight - borderThickness,
        partWidth * progress,
        borderThickness,
      );
      tempGraphics.rect(
        cellWidth - borderThickness,
        cellHeight - partHeight,
        borderThickness,
        partHeight * progress,
      );

      break;
    }
    default: {
      throw new ExhaustiveError(cellType);
    }
  }
}

export function flattenDrums(drums: DrumCollection): GroupedDrum[] {
  return [
    drums.shootingStar && ([drums.shootingStar, "star"] as GroupedDrum),
    ...drums.claps.map((note): GroupedDrum => [note, "clap"]),
    ...drums.kicks.map((note): GroupedDrum => [note, "kick"]),
    ...drums.snares.map((note): GroupedDrum => [note, "snare"]),
    ...drums.hihats.map((note): GroupedDrum => [note, "hihat"]),
    ...drums.openHihats.map((note): GroupedDrum => [note, "openHihat"]),
  ]
    .filter((drum) => drum !== undefined)
    .toSorted((a, b) => a[0].ticks - b[0].ticks);
}
export function groupedDrumsByType(flatDrums: GroupedDrum[]): DrumCell[] {
  const ticks = new Map<
    number,
    {
      star: Note | undefined;
      kick: Note | undefined;
      snare: Note | undefined;
      clap: Note | undefined;
      hihat: Note | undefined;
      openHihat: Note | undefined;
    }
  >();
  for (const [note, type] of flatDrums) {
    if (!ticks.has(note.ticks)) {
      ticks.set(note.ticks, {
        star: undefined,
        kick: undefined,
        snare: undefined,
        clap: undefined,
        hihat: undefined,
        openHihat: undefined,
      });
    }
    const current = ticks.get(note.ticks)!;
    current[type] = note;
  }

  const result: DrumCell[] = [...ticks.values()]
    .flatMap((drum) => [
      match(drum)
        .with(
          { star: P.nonNullable.select(), kick: P.nonNullable },
          (star): DrumCell => [star, "star+kick"],
        )
        .with(
          { kick: P.nonNullable.select(), clap: P.nonNullable },
          (kick): DrumCell => [kick, "kick+clap"],
        )
        .with(
          { kick: P.nonNullable.select(), snare: P.nonNullable },
          (kick): DrumCell => [kick, "kick+snare"],
        )
        .with(
          { kick: P.nonNullable.select() },
          (kick): DrumCell => [kick, "kick"],
        )
        .with(
          { snare: P.nonNullable.select() },
          (snare): DrumCell => [snare, "snare"],
        )
        .with(
          { clap: P.nonNullable.select() },
          (clap): DrumCell => [clap, "clap"],
        )
        .with(P.any, () => undefined)
        .run(),
      match(drum)
        .with(
          { openHihat: P.nonNullable.select() },
          (openHihat): DrumCell => [openHihat, "openHihat"],
        )
        .with(
          { hihat: P.nonNullable.select() },
          (hihat): DrumCell => [hihat, "hihat"],
        )
        .with(P.any, () => undefined)
        .run(),
    ])
    .filter((cell): cell is DrumCell => cell !== undefined);

  return result;
}

const quantize = midi.header.ppq / 2;
export function getSliceType(note: Note, flatDrums: GroupedDrum[]): SliceType {
  const drumsInBeat = flatDrums.filter(
    ([drum]) =>
      Math.floor(drum.ticks / quantize) === Math.floor(note.ticks / quantize),
  );
  const rationalized = drumsInBeat.map(([drum]) => {
    const ticks = drum.ticks % quantize;
    return rationalize(ticks, quantize);
  });
  const numDrumsInBeat = rationalized.reduce(
    (prev, curr) => lcm(prev, curr[1]),
    1,
  );
  const index = Math.round(
    ((note.ticks % quantize) / quantize) * numDrumsInBeat,
  );

  if (numDrumsInBeat > 128) {
    console.log(drumsInBeat);
    throw new Error(
      `too many drums in beat: ${note.ticks} = ${note.time}s, ${note.midi} (${numDrumsInBeat})`,
    );
  }

  return `${index + 1}/${numDrumsInBeat}` as SliceType;
}

export function getNumBeats(ticks: number): number {
  const noteTimeSignature = midi.header.timeSignatures.findLast(
    (v) => v.ticks <= ticks,
  )!;
  const beats =
    (noteTimeSignature.timeSignature[0] / noteTimeSignature.timeSignature[1]) *
    8;
  return Math.round(beats);
}
