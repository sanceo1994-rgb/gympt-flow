export type MatchingStudent = {
  id: string;
  name: string;
  preferredSlotIds: string[];
};

export type MatchingSlot = {
  id: string;
  day: string;
  hour: number;
  capacity: number;
  isClosed: boolean;
};

export type ScheduleAssignment = {
  studentId: string;
  studentName: string;
  slotId: string;
  day: string;
  hour: number;
};

export type MatchingResult = {
  assignments: ScheduleAssignment[];
  unassigned: Array<{ studentId: string; studentName: string; reason: string }>;
};

/**
 * Maximum-cardinality bipartite matching between students and slot capacity
 * units. Closed slots and zero-capacity slots are excluded before matching.
 */
export function maximizeScheduleAssignments(
  students: MatchingStudent[],
  slots: MatchingSlot[],
): MatchingResult {
  const openSlots = new Map(
    slots.filter((slot) => !slot.isClosed && slot.capacity > 0).map((slot) => [slot.id, slot]),
  );
  const studentById = new Map(students.map((student) => [student.id, student]));
  const unitsBySlotId = new Map<string, string[]>();

  for (const slot of openSlots.values()) {
    unitsBySlotId.set(
      slot.id,
      Array.from({ length: slot.capacity }, (_, index) => `${slot.id}::${index}`),
    );
  }

  const preferredUnits = new Map(
    students.map((student) => [
      student.id,
      student.preferredSlotIds.flatMap((slotId) => unitsBySlotId.get(slotId) ?? []),
    ]),
  );
  const unitToStudent = new Map<string, string>();

  function findAugmentingPath(
    studentId: string,
    visitedUnits: Set<string>,
    visitedStudents: Set<string>,
  ): boolean {
    if (visitedStudents.has(studentId)) return false;
    visitedStudents.add(studentId);

    for (const unitId of preferredUnits.get(studentId) ?? []) {
      if (visitedUnits.has(unitId)) continue;
      visitedUnits.add(unitId);
      const occupyingStudentId = unitToStudent.get(unitId);

      if (
        occupyingStudentId === undefined ||
        findAugmentingPath(occupyingStudentId, visitedUnits, visitedStudents)
      ) {
        unitToStudent.set(unitId, studentId);
        return true;
      }
    }

    return false;
  }

  // Scarce-choice students first improves stability; augmenting paths still
  // guarantee maximum cardinality regardless of this ordering.
  const orderedStudents = [...students].sort((a, b) => {
    const choiceDelta =
      (preferredUnits.get(a.id)?.length ?? 0) - (preferredUnits.get(b.id)?.length ?? 0);
    return choiceDelta || a.id.localeCompare(b.id);
  });

  for (const student of orderedStudents) {
    findAugmentingPath(student.id, new Set(), new Set());
  }

  const assignmentByStudent = new Map<string, ScheduleAssignment>();
  for (const [unitId, studentId] of unitToStudent) {
    const slotId = unitId.slice(0, unitId.lastIndexOf("::"));
    const slot = openSlots.get(slotId);
    const student = studentById.get(studentId);
    if (!slot || !student) continue;
    assignmentByStudent.set(studentId, {
      studentId,
      studentName: student.name,
      slotId,
      day: slot.day,
      hour: slot.hour,
    });
  }

  const assignments = students.flatMap((student) => {
    const assignment = assignmentByStudent.get(student.id);
    return assignment ? [assignment] : [];
  });
  const unassigned = students
    .filter((student) => !assignmentByStudent.has(student.id))
    .map((student) => ({
      studentId: student.id,
      studentName: student.name,
      reason:
        (preferredUnits.get(student.id)?.length ?? 0) === 0
          ? "선택한 시간이 모두 닫혔어요"
          : "선택한 시간이 다른 회원과 모두 겹쳐요",
    }));

  return { assignments, unassigned };
}

// ---------------------------------------------------------------------------
// Minute-precise placement on a 10-minute grid.
// ---------------------------------------------------------------------------

export const START_STEP_MINUTES = 10;
export const HOUR_CELLS = [0, 10, 20, 30, 40, 50];
export const SESSION_LENGTH_OPTIONS = [20, 30, 50, 60];
const OT_MINUTES = 20;
const PT_MINUTES = 50;
const MINUTES_PER_DAY = 24 * 60;
const DAY_ORDER = "월화수목금토일";

/** `start` is minutes from midnight (Korean wall-clock time). */
export type TimedSession = { day: string; start: number; minutes: number };

export type AvailableStudent = {
  id: string;
  name: string;
  isOt: boolean;
  /** 10-minute cells the student can make, as cellKey(day, start). */
  cells: string[];
};

export type PlacedSession = TimedSession & { studentId: string; studentName: string };

/** Same rule as public.is_ot_member() in the database. */
export function isOtMember(remaining: number, total: number, memo?: string | null) {
  return (memo ?? "").includes("[OT]") || (remaining <= 0 && total <= 0);
}

export function defaultSessionMinutes(isOt: boolean) {
  return isOt ? OT_MINUTES : PT_MINUTES;
}

export function formatClock(minutesFromMidnight: number) {
  const hour = Math.floor(minutesFromMidnight / 60) % 24;
  return `${String(hour).padStart(2, "0")}:${String(minutesFromMidnight % 60).padStart(2, "0")}`;
}

export function formatClockRange(start: number, minutes: number) {
  return `${formatClock(start)}–${formatClock(start + minutes)}`;
}

/** "월 10시" for a whole hour, "월 10시 (20–60분)" when only part of it works. */
export function formatHourPick(day: string, hour: number, minutes: number[]) {
  const label = `${day} ${String(hour).padStart(2, "0")}시`;
  if (minutes.length >= HOUR_CELLS.length) return label;
  const ranges: [number, number][] = [];
  for (const minute of [...minutes].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && last[1] === minute) last[1] = minute + START_STEP_MINUTES;
    else ranges.push([minute, minute + START_STEP_MINUTES]);
  }
  return `${label} (${ranges.map(([from, to]) => `${from}–${to}`).join(", ")}분)`;
}

export function sessionsOverlap(a: TimedSession, b: TimedSession) {
  return a.day === b.day && a.start < b.start + b.minutes && b.start < a.start + a.minutes;
}

export function cellKey(day: string, start: number) {
  return `${day}-${start}`;
}

export function sessionCells({ day, start, minutes }: TimedSession) {
  const keys: string[] = [];
  for (let t = start; t < start + minutes; t += START_STEP_MINUTES) keys.push(cellKey(day, t));
  return keys;
}

/** Every start at which a session of this length fits inside the cells. */
export function possibleStarts(cells: Iterable<string>, minutes: number): TimedSession[] {
  const available = new Set(cells);
  return [...available]
    .map((key) => {
      const split = key.lastIndexOf("-");
      return { day: key.slice(0, split), start: Number(key.slice(split + 1)), minutes };
    })
    .filter(
      (session) =>
        session.start + minutes <= MINUTES_PER_DAY &&
        sessionCells(session).every((key) => available.has(key)),
    )
    .sort((a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || a.start - b.start);
}

// Upper bound on search work, so a crowded week can never freeze the page.
const SEARCH_BUDGET = 3000;
const SEARCH_DEPTH = 5;

type Placement = Map<string, TimedSession>;

/**
 * Places as many of the students as possible, then shifts them together so the
 * time left over stays usable.
 *
 * Choosing starts for everyone optimally is a hard scheduling problem, so this
 * improves several starting points by re-seating students who are in the way.
 * One of the starting points is the exact best on-the-hour timetable, so the
 * result is never worse than that.
 */
function placeAsManyAsPossible(
  students: AvailableStudent[],
  minutes: number,
  openCells: Set<string>,
  fixed: TimedSession[],
): Placement {
  const options = new Map(
    students.map((student) => [
      student.id,
      possibleStarts(
        student.cells.filter((key) => openCells.has(key)),
        minutes,
      ).filter((option) => !fixed.some((other) => sessionsOverlap(option, other))),
    ]),
  );
  // Fewest choices first; id keeps the result stable between reloads.
  const ordered = students
    .map((student) => student.id)
    .sort(
      (a, b) => (options.get(a)?.length ?? 0) - (options.get(b)?.length ?? 0) || a.localeCompare(b),
    );
  const blockers = (placement: Placement, option: TimedSession) =>
    [...placement].filter(([, other]) => sessionsOverlap(option, other)).map(([id]) => id);

  let budget = 0;
  const seat = (
    placement: Placement,
    id: string,
    locked: Set<string>,
    depth: number,
  ): Placement | null => {
    const choices = (options.get(id) ?? []).map((option) => ({
      option,
      inTheWay: blockers(placement, option),
    }));
    const free = choices.find((choice) => choice.inTheWay.length === 0);
    if (free) return new Map(placement).set(id, free.option);
    if (depth === 0) return null;
    const nextLocked = new Set(locked).add(id);
    for (const { option, inTheWay } of choices.sort(
      (a, b) => a.inTheWay.length - b.inTheWay.length,
    )) {
      if (budget <= 0) return null;
      if (inTheWay.some((other) => nextLocked.has(other))) continue;
      budget -= 1;
      let next: Placement | null = new Map(placement);
      for (const other of inTheWay) next.delete(other);
      next.set(id, option);
      for (const other of inTheWay) {
        next = seat(next, other, nextLocked, depth - 1);
        if (!next) break;
      }
      // Re-seating one student must not have pushed another one out.
      if (next && next.size > placement.size) return next;
    }
    return null;
  };

  const seeds: Placement[] = [];
  const onTheHour = new Map<string, TimedSession>();
  for (const list of options.values()) {
    for (const option of list) {
      if (option.start % 60 === 0) onTheHour.set(cellKey(option.day, option.start), option);
    }
  }
  if (minutes <= 60) {
    const matching = maximizeScheduleAssignments(
      students.map((student) => ({
        id: student.id,
        name: student.name,
        preferredSlotIds: (options.get(student.id) ?? [])
          .map((option) => cellKey(option.day, option.start))
          .filter((key) => onTheHour.has(key)),
      })),
      [...onTheHour].map(([id, option]) => ({
        id,
        day: option.day,
        hour: option.start / 60,
        capacity: 1,
        isClosed: false,
      })),
    );
    seeds.push(
      new Map(
        matching.assignments.flatMap((a) => {
          const option = onTheHour.get(a.slotId);
          return option ? [[a.studentId, option] as const] : [];
        }),
      ),
    );
  }
  // Earliest finish first, which packs sessions back to back.
  const sweep: Placement = new Map();
  for (const { id, option } of ordered
    .flatMap((id) => (options.get(id) ?? []).map((option) => ({ id, option })))
    .sort(
      (a, b) =>
        DAY_ORDER.indexOf(a.option.day) - DAY_ORDER.indexOf(b.option.day) ||
        a.option.start - b.option.start,
    )) {
    if (!sweep.has(id) && blockers(sweep, option).length === 0) sweep.set(id, option);
  }
  seeds.push(sweep, new Map());

  // How usable a day's remaining time is: first the number of OT sessions that
  // still fit, then how few separate pieces the free time is cut into.
  const dayScore = (day: string, placement: Placement) => {
    const sessions = [...fixed, ...placement.values()].filter((session) => session.day === day);
    const taken = new Set(sessions.flatMap(sessionCells));
    let score = 0;
    let gap = 0;
    for (let t = 0; t <= MINUTES_PER_DAY; t += START_STEP_MINUTES) {
      const key = cellKey(day, t);
      if (openCells.has(key) && !taken.has(key)) {
        gap += START_STEP_MINUTES;
      } else if (gap > 0) {
        score += Math.floor(gap / OT_MINUTES) * 1000 - 1;
        gap = 0;
      }
    }
    return score;
  };
  const tidy = (initial: Placement) => {
    const placement = new Map(initial);
    for (let pass = 0; pass < 6; pass += 1) {
      let improved = false;
      for (const id of ordered) {
        const current = placement.get(id);
        if (!current) continue;
        const others = new Map(placement);
        others.delete(id);
        const without = new Map<string, number>();
        const gain = (option: TimedSession) => {
          if (!without.has(option.day)) without.set(option.day, dayScore(option.day, others));
          return (
            dayScore(option.day, new Map(others).set(id, option)) - (without.get(option.day) ?? 0)
          );
        };
        let best = current;
        let bestGain = gain(current);
        for (const option of options.get(id) ?? []) {
          if (blockers(others, option).length) continue;
          const optionGain = gain(option);
          if (optionGain > bestGain) {
            best = option;
            bestGain = optionGain;
          }
        }
        if (best !== current) {
          placement.set(id, best);
          improved = true;
        }
      }
      if (!improved) break;
    }
    return placement;
  };
  const totalScore = (placement: Placement) =>
    [...DAY_ORDER].reduce((sum, day) => sum + dayScore(day, placement), 0);

  const improved = seeds.map((seed) => {
    let placement = seed;
    budget = SEARCH_BUDGET;
    for (const id of ordered) {
      if (!placement.has(id)) placement = seat(placement, id, new Set(), SEARCH_DEPTH) ?? placement;
    }
    return placement;
  });
  const most = Math.max(...improved.map((placement) => placement.size));
  return improved
    .filter((placement) => placement.size === most)
    .map(tidy)
    .map((placement) => ({ placement, score: totalScore(placement) }))
    .reduce((a, b) => (b.score > a.score ? b : a)).placement;
}

/**
 * Recommends a start time for every student around the `fixed` (already
 * confirmed) sessions, which are never moved. PT members are placed first; OT
 * members only ever get time that no PT member was given.
 */
export function allocateSessions(
  students: AvailableStudent[],
  openCells: Set<string>,
  fixed: TimedSession[],
) {
  const assignments: PlacedSession[] = [];
  const unassigned: MatchingResult["unassigned"] = [];

  for (const isOt of [false, true]) {
    const group = students.filter((student) => student.isOt === isOt);
    if (!group.length) continue;
    const minutes = defaultSessionMinutes(isOt);
    const placement = placeAsManyAsPossible(group, minutes, openCells, [...fixed, ...assignments]);
    for (const student of group) {
      const session = placement.get(student.id);
      if (session) {
        assignments.push({ ...session, studentId: student.id, studentName: student.name });
        continue;
      }
      const open = student.cells.filter((key) => openCells.has(key));
      unassigned.push({
        studentId: student.id,
        studentName: student.name,
        reason: !open.length
          ? "선택한 시간이 모두 닫혔어요"
          : !possibleStarts(open, minutes).length
            ? `${minutes}분 이상 이어지는 시간이 없어요`
            : "선택한 시간이 다른 회원과 모두 겹쳐요",
      });
    }
  }

  return { assignments, unassigned };
}
