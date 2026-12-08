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
    slots
      .filter((slot) => !slot.isClosed && slot.capacity > 0)
      .map((slot) => [slot.id, slot]),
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
    const choiceDelta = (preferredUnits.get(a.id)?.length ?? 0) - (preferredUnits.get(b.id)?.length ?? 0);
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
      reason: (preferredUnits.get(student.id)?.length ?? 0) === 0
        ? "선택한 시간이 모두 닫혔어요"
        : "선택한 시간이 다른 회원과 모두 겹쳐요",
    }));

  return { assignments, unassigned };
}

// ---------------------------------------------------------------------------
// Minute-precise placement. Students pick whole hours; the start minute and
// length only exist from the trainer's recommendation/confirmation onwards.
// ---------------------------------------------------------------------------

export const START_STEP_MINUTES = 10;
export const SESSION_LENGTH_OPTIONS = [20, 30, 50, 60];
const MINUTES_PER_DAY = 24 * 60;

/** `start` is minutes from midnight (Korean wall-clock time). */
export type TimedSession = { day: string; start: number; minutes: number };

export type TimedStudent = MatchingStudent & { minutes: number };

/** Same rule as public.is_ot_member() in the database. */
export function isOtMember(remaining: number, total: number, memo?: string | null) {
  return (memo ?? "").includes("[OT]") || (remaining <= 0 && total <= 0);
}

export function defaultSessionMinutes(isOt: boolean) {
  return isOt ? 20 : 50;
}

export function formatClock(minutesFromMidnight: number) {
  const hour = Math.floor(minutesFromMidnight / 60) % 24;
  return `${String(hour).padStart(2, "0")}:${String(minutesFromMidnight % 60).padStart(2, "0")}`;
}

export function formatClockRange(start: number, minutes: number) {
  return `${formatClock(start)}–${formatClock(start + minutes)}`;
}

export function sessionsOverlap(a: TimedSession, b: TimedSession) {
  return a.day === b.day && a.start < b.start + b.minutes && b.start < a.start + a.minutes;
}

/**
 * Recommends a start time for every student around the `fixed` (already
 * confirmed) sessions, which are never moved.
 *
 * 1. Maximum matching of students to on-the-hour starts.
 * 2. Whoever is left is fitted into the remaining gaps on a 10-minute grid,
 *    preferring a start right after another session. The whole session must
 *    stay inside open hours the student picked.
 */
export function allocateSessions(
  students: TimedStudent[],
  slots: MatchingSlot[],
  fixed: TimedSession[],
) {
  const openSlots = new Map(
    slots.filter((slot) => !slot.isClosed && slot.capacity > 0).map((slot) => [slot.id, slot]),
  );
  const isFree = (session: TimedSession, occupied: TimedSession[]) =>
    !occupied.some((other) => sessionsOverlap(session, other));

  const matching = maximizeScheduleAssignments(
    students.map((student) => ({
      ...student,
      preferredSlotIds: student.preferredSlotIds.filter((slotId) => {
        const slot = openSlots.get(slotId);
        return (
          !!slot &&
          student.minutes <= 60 &&
          isFree({ day: slot.day, start: slot.hour * 60, minutes: student.minutes }, fixed)
        );
      }),
    })),
    // One trainer runs one session at a time, whatever the slot's capacity.
    slots.map((slot) => ({ ...slot, capacity: Math.min(slot.capacity, 1) })),
  );

  const studentById = new Map(students.map((student) => [student.id, student]));
  const placed = matching.assignments.map((assignment) => ({
    studentId: assignment.studentId,
    studentName: assignment.studentName,
    day: assignment.day,
    start: assignment.hour * 60,
    minutes: studentById.get(assignment.studentId)?.minutes ?? 50,
  }));
  const unassigned: MatchingResult["unassigned"] = [];

  for (const { studentId } of matching.unassigned) {
    const student = studentById.get(studentId);
    if (!student) continue;
    const picked = student.preferredSlotIds.flatMap((slotId) => openSlots.get(slotId) ?? []);
    const pickedHours = new Set(picked.map((slot) => `${slot.day}-${slot.hour}`));
    const occupied = [...fixed, ...placed];
    const candidates: TimedSession[] = [];
    for (const slot of picked) {
      for (let minute = 0; minute < 60; minute += START_STEP_MINUTES) {
        const candidate = { day: slot.day, start: slot.hour * 60 + minute, minutes: student.minutes };
        const end = candidate.start + candidate.minutes;
        if (end > MINUTES_PER_DAY) continue;
        let covered = true;
        for (let hour = slot.hour; hour * 60 < end; hour += 1) {
          if (!pickedHours.has(`${slot.day}-${hour}`)) covered = false;
        }
        if (covered && isFree(candidate, occupied)) candidates.push(candidate);
      }
    }
    const best =
      candidates.find((candidate) =>
        occupied.some(
          (other) => other.day === candidate.day && other.start + other.minutes === candidate.start,
        ),
      ) ?? candidates[0];
    if (best) {
      placed.push({ studentId, studentName: student.name, ...best });
    } else {
      unassigned.push({
        studentId,
        studentName: student.name,
        reason: picked.length
          ? "선택한 시간이 다른 회원과 모두 겹쳐요"
          : "선택한 시간이 모두 닫혔어요",
      });
    }
  }

  return { assignments: placed, unassigned };
}
