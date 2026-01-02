import vs from "./shader.vert?raw";
import fs from "./shader.frag?raw";
import type p5 from "p5";
import type { State } from "../state";
import { fg, frameRate, initMeasure, songLength } from "../const";
import { getCurrentTick, midi } from "../midi";
import { saturate } from "../utils";

let shader: p5.Shader;
let curveGraphics: p5.Graphics;
let croppedCurveGraphics: p5.Graphics;
let renderedCurveGraphics: p5.Graphics;
let prevFrameGraphics: p5.Graphics;
let circleGraphics: p5.Graphics;

const texts = ["D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B", "C", "C#"];
const notes = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1];
const onScaleD = [0, 2, 4, 5, 7, 9, 11];
const onScaleDSharp = [1, 3, 5, 6, 8, 10, 0];
const scaleChangeMeasure = 21;

const chordCategoryIndex = midi.tracks.findIndex(
  (track) => track.name === "chords",
);
const chordTrack = midi.tracks[chordCategoryIndex + 4];
const subChordTrack = midi.tracks[chordCategoryIndex + 1];
const bassTrackIndex = midi.tracks.findIndex((track) => track.name === "bass");
const bassTrack = midi.tracks[bassTrackIndex + 1];

export const draw = import.meta.hmrify((p: p5, state: State) => {
  const currentOnScale =
    state.currentMeasure >= scaleChangeMeasure ? onScaleDSharp : onScaleD;
  if (!shader) {
    console.log("create shader");
    shader = p.createShader(vs, fs);
  }
  if (!curveGraphics) {
    curveGraphics = p.createGraphics(p.width * 2, p.height);
    curveGraphics.translate(p.width / 2, 0);
    renderedCurveGraphics = p.createGraphics(p.width, p.height, p.WEBGL);
    croppedCurveGraphics = p.createGraphics(p.width, p.height);
    circleGraphics = p.createGraphics(p.width, p.height);
    prevFrameGraphics = p.createGraphics(p.width, p.height);

    renderedCurveGraphics.shader(shader);
  }
  curveGraphics.clear();
  croppedCurveGraphics.clear();
  renderedCurveGraphics.clear();

  circleGraphics.clear();

  const textWidths = [];

  circleGraphics.fill(fg);
  circleGraphics.textSize(64);
  circleGraphics.textAlign(p.CENTER, p.CENTER);
  circleGraphics.textFont("M+ 2p Light");
  const textHeight = circleGraphics.textAscent() + circleGraphics.textDescent();
  const outerRadius = Math.min(p.width, p.height) * 0.5 - 8;
  const textRadius = outerRadius - textHeight * 1.3;
  for (let i = 0; i < 12; i++) {
    circleGraphics.push();
    const rad = ((Math.PI * 2) / 12) * i;
    const posRad = ((Math.PI * 2) / 12) * (i + 3);
    const targetX = p.width / 2 + Math.cos(posRad) * -textRadius;
    const targetY = p.height / 2 + Math.sin(posRad) * -textRadius;

    const x = Math.cos(-rad) * targetX - Math.sin(-rad) * targetY;
    const y = Math.sin(-rad) * targetX + Math.cos(-rad) * targetY;

    circleGraphics.rotate((p.TWO_PI / 12) * i);
    // circleGraphics.text(texts[i], x, y);
    circleGraphics.pop();
    textWidths.push(circleGraphics.textWidth(texts[i]));
  }

  circleGraphics.tint(255, 192);
  circleGraphics.image(prevFrameGraphics, 0, 0);
  circleGraphics.noTint();
  prevFrameGraphics.clear();

  const currentUpperNotes = chordTrack.notes.filter(
    (note) =>
      note.ticks <=
        midi.header.secondsToTicks(state.currentFrame / frameRate) &&
      note.ticks + note.durationTicks >=
        midi.header.secondsToTicks(state.currentFrame / frameRate),
  );
  const subCurrentUpperNotes = subChordTrack.notes.filter(
    (note) =>
      note.ticks <=
        midi.header.secondsToTicks(state.currentFrame / frameRate) &&
      note.ticks + note.durationTicks >=
        midi.header.secondsToTicks(state.currentFrame / frameRate),
  );
  const lastBaseNote = bassTrack.notes.findLast(
    (note) =>
      note.ticks <=
        midi.header.secondsToTicks(state.currentFrame / frameRate) &&
      note.ticks + note.durationTicks >=
        midi.header.secondsToTicks(state.currentFrame / frameRate),
  );

  const isNc = subCurrentUpperNotes.length === 0;

  for (let i = 0; i < 12; i++) {
    curveGraphics.noStroke();
    const upperNote = currentUpperNotes.findLast(
      (note) => note.midi % 12 === notes[i],
    );
    curveGraphics.fill([...saturate(fg, 0.7), upperNote ? 255 : 0]);
    const x = (i - 0.5) * (p.width / 12);
    const x2 = (i + 0.5) * (p.width / 12);
    curveGraphics.rect(x, 0.25 * p.height, x2 - x, 0.2 * p.height);

    if (i === (state.currentMeasure >= scaleChangeMeasure ? 1 : 0)) {
      curveGraphics.fill([...fg, 8]);
      curveGraphics.rect(x, 0.25 * p.height, x2 - x, 0.35 * p.height);
    }
    if (
      isNc
        ? lastBaseNote && lastBaseNote.midi % 12 === notes[i]
        : Math.min(...subCurrentUpperNotes.map((n) => n.midi)) % 12 === notes[i]
    ) {
      curveGraphics.fill(...saturate(fg, 0.7)),
        curveGraphics.rect(x, 0.45 * p.height, x2 - x, 0.05 * p.height);
    }
    if (!currentOnScale.includes(i)) {
      curveGraphics.fill([...fg, 255]);
      curveGraphics.rect(x, 0.5 * p.height, x2 - x, 0.1 * p.height);
    }
  }
  for (let i = 0; i < 12; i++) {
    curveGraphics.noFill();
    curveGraphics.stroke(fg);
    curveGraphics.strokeWeight(2);
    const leftX = ((i - 0.5) * (p.width / 12)) % p.width;
    const centerX = (i * (p.width / 12)) % p.width;
    const centerLeftX = centerX - textWidths[i] * 0.5;
    const centerRightX = centerX + textWidths[i] * 0.5;
    const rightX = ((i + 0.5) * (p.width / 12)) % p.width;
    const nextCenterX = (i + 1) * (p.width / 12);
    curveGraphics.line(leftX, 0.25 * p.height, leftX, 0.6 * p.height);
    curveGraphics.strokeWeight(4);
    curveGraphics.line(leftX, 0.25 * p.height, centerLeftX, 0.25 * p.height);
    curveGraphics.line(centerRightX, 0.25 * p.height, rightX, 0.25 * p.height);
    curveGraphics.strokeWeight(4);
    curveGraphics.line(centerX, 0.45 * p.height, nextCenterX, 0.45 * p.height);
    curveGraphics.line(centerX, 0.5 * p.height, nextCenterX, 0.5 * p.height);
    curveGraphics.line(centerX, 0.6 * p.height, nextCenterX, 0.6 * p.height);
  }
  curveGraphics.line(-p.width, 0.6 * p.height, p.width * 2, 0.6 * p.height);
  curveGraphics.line(-p.width, 0.5 * p.height, p.width * 2, 0.5 * p.height);
  curveGraphics.line(-p.width, 0.45 * p.height, p.width * 2, 0.45 * p.height);

  const startPadding = midi.header.ticksToSeconds(
    initMeasure * 4 * midi.header.ppq,
  );
  const songProgress =
    Math.max(0, state.currentFrame / frameRate - startPadding) /
    (songLength - startPadding - 0.1);
  curveGraphics.fill([...fg, 16]);
  curveGraphics.noStroke();
  curveGraphics.rect(0, 0.6 * p.height, p.width * songProgress, 0.4 * p.height);

  shader.setUniform("u_resolution", [p.width, p.height]);
  shader.setUniform("u_texResolution", [
    curveGraphics.width,
    curveGraphics.height,
  ]);
  croppedCurveGraphics.image(curveGraphics, -p.width / 2, 0);
  croppedCurveGraphics.image(curveGraphics, p.width / 2, 0);
  shader.setUniform("u_texture", croppedCurveGraphics);
  renderedCurveGraphics.quad(-1, -1, 1, -1, 1, 1, -1, 1);

  circleGraphics.image(renderedCurveGraphics, 0, 0);

  circleGraphics.fill(fg);
  circleGraphics.textSize(64);
  circleGraphics.textAlign(p.CENTER, p.CENTER);
  circleGraphics.textFont("M+ 2p Light");
  for (let i = 0; i < 12; i++) {
    circleGraphics.push();
    const rad = ((Math.PI * 2) / 12) * i;
    const posRad = ((Math.PI * 2) / 12) * (i + 3);
    const targetX = p.width / 2 + Math.cos(posRad) * -textRadius;
    const targetY = p.height / 2 + Math.sin(posRad) * -textRadius;

    const x = Math.cos(-rad) * targetX - Math.sin(-rad) * targetY;
    const y = Math.sin(-rad) * targetX + Math.cos(-rad) * targetY;

    circleGraphics.rotate((p.TWO_PI / 12) * i);
    circleGraphics.text(texts[i], x, y);
    circleGraphics.pop();
    textWidths.push(circleGraphics.textWidth(texts[i]));
  }
  prevFrameGraphics.image(circleGraphics, 0, 0);

  p.image(circleGraphics, 0, 0);
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    curveGraphics.remove();
    renderedCurveGraphics.remove();
    croppedCurveGraphics.remove();
    circleGraphics.remove();
    prevFrameGraphics.remove();
  });
}
