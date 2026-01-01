import type p5 from "p5";
import rawChords from "../assets/chords.yml";
import type { State } from "../state";
import { getCurrentMeasure, midi } from "../midi";
import { fg, frameRate, initMeasure } from "../const";
import { easeOutQuint } from "../easing";

const bpmBounceFrames = 18;

const scaleChangeMeasure = 21;

export const draw = import.meta.hmrify((p: p5, state: State) => {
  const graphics = import.meta.autoGraphics(p, "graphics", p.width, p.height);
  graphics.clear();

  graphics.textSize(32);
  graphics.textFont("M PLUS 2");
  graphics.fill(fg);
  graphics.textAlign(p.LEFT, p.BOTTOM);
  graphics.text("春の海（Nanashi.'s 2026 Remix) - Nanashi.", 48, p.height - 48);

  graphics.textAlign(p.RIGHT, p.BOTTOM);
  const currentTempoIndex = getCurrentTempoIndex(state.currentTick);
  const currentTempo = midi.header.tempos[currentTempoIndex];
  const currentBpm = Math.round(currentTempo?.bpm ?? 0);
  const bpmChangeTick = getBpmChangeTick(currentTempoIndex);
  const bpmChangeTime = midi.header.ticksToSeconds(bpmChangeTick);
  const bpmElapsedFrames = (state.currentTime - bpmChangeTime) * frameRate;
  const bpmProgress = Math.min(
    Math.max(bpmElapsedFrames / bpmBounceFrames, 0),
    1,
  );
  graphics.push();
  graphics.text(
    `BPM: ${currentBpm}`,
    p.width - 48,
    p.height - 48 + (1 - easeOutQuint(bpmProgress)) * 4,
  );
  graphics.pop();

  graphics.textAlign(p.LEFT, p.TOP);
  if (state.currentMeasure >= scaleChangeMeasure) {
    const progress = Math.min(
      Math.max((state.currentMeasure - scaleChangeMeasure) * frameRate, 0) /
        bpmBounceFrames,
      1,
    );
    graphics.text("Key: D# major", 48, 48 + (1 - easeOutQuint(progress)) * 4);
  } else {
    graphics.text("Key: D major", 48, 48);
  }

  graphics.textAlign(p.RIGHT, p.TOP);
  const m = getCurrentMeasure(state);
  const measureValue = m >= 33.98 ? 34 : m;
  graphics.text(
    `Measure: ${Math.max(measureValue - initMeasure, 0).toFixed(2)}`,
    p.width - 48,
    48,
  );

  p.image(graphics, 0, 0);
});

const getCurrentTempoIndex = (currentTick: number): number => {
  const tempos = midi.header.tempos;
  for (let i = tempos.length - 1; i >= 0; i -= 1) {
    if (tempos[i].ticks <= currentTick) {
      return i;
    }
  }
  return 0;
};

const getBpmChangeTick = (tempoIndex: number): number => {
  const tempos = midi.header.tempos;
  if (tempos.length === 0) {
    return 0;
  }

  let changeIndex = Math.max(tempoIndex, 0);
  while (
    changeIndex > 0 &&
    tempos[changeIndex].bpm === tempos[changeIndex - 1].bpm
  ) {
    changeIndex -= 1;
  }

  return tempos[changeIndex].ticks;
};
