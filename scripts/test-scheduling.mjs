import assert from "node:assert/strict";
import {
  allocateSessions,
  cellKey,
  formatClockRange,
  formatHourPick,
  isOtMember,
  maximizeScheduleAssignments,
  possibleStarts,
  sessionCells,
  sessionsOverlap,
} from "../src/lib/maximize-schedule.ts";

const slots = [
  { id: "mon-19", day: "월", hour: 19, capacity: 1, isClosed: false },
  { id: "mon-20", day: "월", hour: 20, capacity: 1, isClosed: false },
  { id: "tue-07", day: "화", hour: 7, capacity: 1, isClosed: false },
  { id: "wed-19", day: "수", hour: 19, capacity: 1, isClosed: false },
  { id: "fri-19", day: "금", hour: 19, capacity: 1, isClosed: false },
];

const adversarialCohort = [
  { id: "1", name: "김지원", preferredSlotIds: ["mon-19", "mon-20"] },
  { id: "2", name: "박서윤", preferredSlotIds: ["mon-19"] },
  { id: "3", name: "최유나", preferredSlotIds: ["tue-07", "wed-19"] },
  { id: "4", name: "정수민", preferredSlotIds: ["tue-07"] },
  { id: "5", name: "한승호", preferredSlotIds: ["wed-19", "fri-19"] },
];

const fullMatch = maximizeScheduleAssignments(adversarialCohort, slots);
assert.equal(fullMatch.assignments.length, 5, "all five responders must be assigned");
assert.equal(fullMatch.unassigned.length, 0);
assert.equal(fullMatch.assignments.find((item) => item.studentName === "박서윤")?.slotId, "mon-19");
assert.equal(fullMatch.assignments.find((item) => item.studentName === "정수민")?.slotId, "tue-07");

const closedSlotResult = maximizeScheduleAssignments(adversarialCohort, [
  ...slots.filter((slot) => slot.id !== "mon-19"),
  { ...slots[0], isClosed: true },
]);
assert.equal(closedSlotResult.assignments.length, 4);
assert.equal(closedSlotResult.unassigned.length, 1);

const capacityResult = maximizeScheduleAssignments(
  [
    { id: "a", name: "A", preferredSlotIds: ["group"] },
    { id: "b", name: "B", preferredSlotIds: ["group"] },
  ],
  [{ id: "group", day: "토", hour: 10, capacity: 2, isClosed: false }],
);
assert.equal(capacityResult.assignments.length, 2, "slot capacity must be respected");

// Ten-minute allocation
const cells = (day, from, to) => {
  const keys = [];
  for (let t = from; t < to; t += 10) keys.push(cellKey(day, t));
  return keys;
};
const pt = (id, ...ranges) => ({ id, name: id, isOt: false, cells: ranges.flat() });
const ot = (id, ...ranges) => ({ id, name: id, isOt: true, cells: ranges.flat() });
const at = (h, m = 0) => h * 60 + m;
const times = (result) =>
  Object.fromEntries(
    result.assignments.map((a) => [a.studentId, formatClockRange(a.start, a.minutes)]),
  );
const assertNoOverlap = (sessions) => {
  for (const a of sessions)
    for (const b of sessions) assert.ok(a === b || !sessionsOverlap(a, b), "never overlaps");
};
const morning = new Set(cells("월", at(10), at(13)));

const packed = allocateSessions(
  ["a", "b", "c"].map((id) => pt(id, cells("월", at(10), at(13)))),
  morning,
  [],
);
assert.deepEqual(
  Object.values(times(packed)).sort(),
  ["10:00–10:50", "10:50–11:40", "11:40–12:30"],
  "PT sessions run back to back so the rest stays usable",
);

const shortWindow = allocateSessions(
  ["a", "b", "c"].map((id) => pt(id, cells("월", at(10), at(12, 30)))),
  morning,
  [],
);
assert.equal(shortWindow.assignments.length, 3, "three PTs fit where on-the-hour starts allow two");

const priority = allocateSessions(
  [ot("ot", cells("월", at(10), at(10, 50))), pt("pt", cells("월", at(10), at(10, 50)))],
  morning,
  [],
);
assert.deepEqual(times(priority), { pt: "10:00–10:50" }, "OT never takes a PT member's place");
assert.equal(priority.unassigned[0].studentId, "ot");

const leftover = allocateSessions(
  [ot("x", cells("월", at(10), at(13))), ot("y", cells("월", at(10), at(13)))],
  morning,
  [
    { day: "월", start: at(10), minutes: 50 },
    { day: "월", start: at(11, 10), minutes: 50 },
    { day: "월", start: at(12, 20), minutes: 40 },
  ],
);
assert.deepEqual(Object.values(times(leftover)).sort(), ["10:50–11:10", "12:00–12:20"]);

const tooShort = allocateSessions([pt("a", cells("월", at(10), at(10, 40)))], morning, []);
assert.equal(tooShort.unassigned[0].reason, "50분 이상 이어지는 시간이 없어요");
const closedPick = allocateSessions([pt("a", cells("화", at(10), at(11)))], morning, []);
assert.equal(closedPick.unassigned[0].reason, "선택한 시간이 모두 닫혔어요");

assert.equal(formatHourPick("월", 9, [0, 10, 20, 30, 40, 50]), "월 09시");
assert.equal(formatHourPick("월", 10, [20, 30, 50]), "월 10시 (20–40, 50–60분)");
assert.ok(isOtMember(3, 3, "[OT] 체험") && isOtMember(0, 0, null) && !isOtMember(0, 10, "[PT]"));

// Compare against exhaustive search on small random weeks.
let seed = 7;
const random = (n) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * n);
};
const bestCount = (list) => {
  const choices = list.map((s) => possibleStarts(s.cells, 50));
  let best = 0;
  const visit = (i, placed) => {
    if (placed.length + list.length - i <= best) return;
    if (i === list.length) {
      best = placed.length;
      return;
    }
    for (const option of choices[i])
      if (!placed.some((other) => sessionsOverlap(option, other)))
        visit(i + 1, [...placed, option]);
    visit(i + 1, placed);
  };
  visit(0, []);
  return best;
};
const open = new Set(cells("월", at(9), at(13)));
let optimal = 0;
const ROUNDS = 150;
for (let round = 0; round < ROUNDS; round += 1) {
  const list = Array.from({ length: 5 }, (_, i) => {
    const from = at(9) + random(18) * 10;
    return pt(`s${i}`, cells("월", from, Math.min(at(13), from + 50 + random(8) * 10)));
  });
  const result = allocateSessions(list, open, []);
  assertNoOverlap(result.assignments);
  for (const a of result.assignments) {
    const own = new Set(list.find((s) => s.id === a.studentId).cells);
    assert.ok(
      sessionCells(a).every((key) => own.has(key)),
      "stays inside the student's picks",
    );
  }
  if (result.assignments.length === bestCount(list)) optimal += 1;
}
assert.equal(optimal, ROUNDS, "matches exhaustive search on small weeks");

// A full, contested week must stay fast enough to run in the browser.
const week = [..."월화수목금토일"];
const openWeek = new Set(week.flatMap((day) => cells(day, at(6), at(22))));
const crowd = Array.from({ length: 40 }, (_, i) => {
  const picks = Array.from({ length: 4 }, () => {
    const from = at(18) + random(12) * 10;
    return cells(week[random(5)], from, from + 60 + random(6) * 10);
  });
  return i % 4 === 3 ? ot(`s${i}`, ...picks) : pt(`s${i}`, ...picks);
});
const startedAt = performance.now();
const busyWeek = allocateSessions(crowd, openWeek, []);
const elapsed = performance.now() - startedAt;
assertNoOverlap(busyWeek.assignments);
assert.equal(busyWeek.assignments.length + busyWeek.unassigned.length, 40);
assert.ok(elapsed < 2000, `allocation took ${Math.round(elapsed)}ms`);

console.log(
  `scheduling tests passed: matching, ten-minute allocation, PT before OT (${busyWeek.assignments.length}/40 placed in ${Math.round(elapsed)}ms)`,
);
