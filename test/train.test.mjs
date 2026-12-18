import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, connections } from "../js/layout.js";
import { addTrain, trainCars, nearestTrack, hitTrain, trainLength, CAR } from "../js/train.js";

test("a train dropped on the M1 oval sits on the track", () => {
  const L = PRESETS.m1.build();
  const t = addTrain(L, 300, 5, 4);
  assert.ok(t);
  const cars = trainCars(L, t, connections(L));
  assert.equal(cars.length, 4);
  // every car's ends are on the track
  for (const c of cars) for (const p of [c.front, c.back]) assert.ok(nearestTrack(L, p.x, p.y).d < 2.5) // the search samples every 4 mm;
  // cars are a car length apart (chords on curves are a little shorter)
  const d = Math.hypot(cars[0].front.x - cars[0].back.x, cars[0].front.y - cars[0].back.y);
  assert.ok(d > CAR.length - 8 && d <= CAR.length + 0.01);
});

test("a long train follows the oval round the curves", () => {
  const L = PRESETS.m1.build();
  const t = addTrain(L, 600, 0, 10);
  const cars = trainCars(L, t, connections(L));
  const ys = cars.map((c) => c.mid.y);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 300, "goes round a curve");
  assert.equal(trainLength(t), 10 * 130 + 9 * 3);
});

test("turning the train round puts the cars on the other side of its front", () => {
  const L = PRESETS.m1.build();
  const t = addTrain(L, 300, 0, 2);
  const a = trainCars(L, t)[0].mid;
  t.dir = -1;
  const b = trainCars(L, t)[0].mid;
  assert.ok(Math.sign(a.x - 300) !== Math.sign(b.x - 300));
});

test("you can hit the train to select it", () => {
  const L = PRESETS.m1.build();
  const t = addTrain(L, 300, 0, 2);
  const m = trainCars(L, t)[0].mid;
  assert.ok(hitTrain(L, t, m.x, m.y + 8));
  assert.ok(!hitTrain(L, t, m.x, m.y + 30));
});

test("a train runs through a passing loop's turnout on the straight route", () => {
  const L = PRESETS.m2.build();
  const t = addTrain(L, 800, 0, 6);
  const cars = trainCars(L, t, connections(L));
  for (const c of cars) assert.ok(nearestTrack(L, c.mid.x, c.mid.y).d < 8);
});

test("a train runs along double track and round the video dog-bone's balloon", () => {
  const L = PRESETS.dogboneVideo.build();
  const t = addTrain(L, 100, 33, 6); // on the back track of the first double-track piece
  const cars = trainCars(L, t, connections(L));
  for (const c of cars) assert.ok(nearestTrack(L, c.mid.x, c.mid.y).d < 8);
  // six cars are longer than the straight behind it, so the tail is round the balloon
  assert.ok(Math.min(...cars.map((c) => c.mid.y)) < -50);
});

test("the short train has half-length cars and fits the R117 balloons", () => {
  const L = PRESETS.dogboneVideo.build();
  const t = addTrain(L, 100, 33, 3, "shorty");
  assert.equal(trainLength(t), 3 * 60 + 2 * 3);
  const cars = trainCars(L, t, connections(L));
  for (const c of cars) {
    // on a curve the car's chord stays close to the track
    assert.ok(nearestTrack(L, c.mid.x, c.mid.y).d < 8);
  }
});
