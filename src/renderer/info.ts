import type p5 from "p5";
import rawChords from "../assets/chords.yml";
import type { State } from "../state";
import { getCurrentMeasure, midi } from "../midi";
import { fg, initMeasure } from "../const";

export const draw = import.meta.hmrify((p: p5, state: State) => {
  const graphics = import.meta.autoGraphics(p, "graphics", p.width, p.height);
  graphics.clear();

  graphics.textSize(32);
  graphics.textFont("M PLUS 2");
  graphics.fill(fg);
  graphics.textAlign(p.LEFT, p.BOTTOM);
  graphics.text("春の海（Nanashi.'s 2026 Remix) - Nanashi.", 48, p.height - 48);

  graphics.textAlign(p.RIGHT, p.BOTTOM);
  const currentTempo = midi.header.tempos
    .findLast((tempo) => tempo.ticks <= state.currentTick)
    ?.bpm.toFixed(0);
  graphics.text(`BPM: ${currentTempo}`, p.width - 48, p.height - 48);

  graphics.textAlign(p.LEFT, p.TOP);
  graphics.text("Key: D major", 48, 48);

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
