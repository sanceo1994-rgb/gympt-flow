import assert from "node:assert/strict";
import {
  allocateSessions,
  formatClockRange,
  isOtMember,
  maximizeScheduleAssignments,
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

// Minute-precise allocation
const hour = (day, h, isClosed = false) => ({ id: `${day}-${h}`, day, hour: h, capacity: 1, isClosed });
const monday = [hour("월", 10), hour("월", 11), hour("월", 12)];
const student = (id, minutes, ...hours) => ({
  id,
  name: id,
  minutes,
  preferredSlotIds: hours.map((h) => `월-${h}`),
});
const times = (result) =>
  Object.fromEntries(result.assignments.map((a) => [a.studentId, formatClockRange(a.start, a.minutes)]));

const twoOt = allocateSessions([student("a", 20, 10), student("b", 20, 10)], monday, []);
assert.deepEqual(times(twoOt), { a: "10:00–10:20", b: "10:20–10:40" }, "two OTs share one hour");

const aroundFixed = allocateSessions([student("a", 50, 11, 12)], monday, [
  { day: "월", start: 10 * 60 + 30, minutes: 50 },
  { day: "월", start: 12 * 60 + 20, minutes: 40 },
]);
assert.deepEqual(times(aroundFixed), { a: "11:20–12:10" }, "fits between confirmed sessions");

const notPicked = allocateSessions([student("a", 50, 11)], monday, [
  { day: "월", start: 10 * 60 + 30, minutes: 50 },
]);
assert.equal(notPicked.assignments.length, 0, "must not run into an hour the student did not pick");
assert.equal(notPicked.unassigned[0].reason, "선택한 시간이 다른 회원과 모두 겹쳐요");

const closedHour = allocateSessions([student("a", 20, 10)], [hour("월", 10, true)], []);
assert.equal(closedHour.unassigned[0].reason, "선택한 시간이 모두 닫혔어요");

const crowd = allocateSessions(
  Array.from({ length: 8 }, (_, i) => student(`s${i}`, i % 2 ? 20 : 50, 10, 11, 12)),
  monday,
  [],
);
for (const a of crowd.assignments)
  for (const b of crowd.assignments) assert.ok(a === b || !sessionsOverlap(a, b), "never overlaps");
assert.equal(crowd.assignments.length + crowd.unassigned.length, 8);

assert.ok(isOtMember(3, 3, "[OT] 체험") && isOtMember(0, 0, null) && !isOtMember(0, 10, "[PT]"));

console.log("scheduling tests passed: maximum matching, closed slots, capacity, minute allocation");
