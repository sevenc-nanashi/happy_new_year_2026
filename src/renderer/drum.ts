import type p5 from "p5";
import type { State } from "../state";
import { dotUnit } from "../const";
import { useRendererContext } from "../utils";
import { drumVisualizer } from "../components/drumVisualizer";
export const draw = import.meta.hmrify((p: p5, state: State) => {
  const mainGraphics = import.meta.autoGraphics(
    p,
    "visualizerMain",
    p.width,
    p.height,
  );

  const tempGraphics = import.meta.autoGraphics(
    p,
    "visualizerTemp",
    dotUnit * 32,
    dotUnit * 32,
  );

  const areaWidth = p.width * (1 / 4 - 1 / 32);
  const areaBaseX = p.width * (3 / 4);
  const baseY = p.height * (2 / 3) + 36;
  using _context = useRendererContext(mainGraphics);
  {
    using _context = useRendererContext(mainGraphics);
    mainGraphics.clear();
    mainGraphics.translate(areaBaseX, baseY);
    mainGraphics.drawingContext.shadowColor = "transparent";
    drumVisualizer(mainGraphics, tempGraphics, state, areaWidth, dotUnit);
  }
  {
    using _context = useRendererContext(p);
    p.image(mainGraphics, 0, 0, p.width, p.height);
  }
});
