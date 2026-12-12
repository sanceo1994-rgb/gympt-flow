/** 이번 주에서 offset 주 뒤의 월요일~일요일 날짜 */
export function getWeekDates(offset: number) {
  const monday = new Date();
  const mondayDistance = (monday.getDay() + 6) % 7;
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - mondayDistance + offset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + i);
    return date;
  });
}
