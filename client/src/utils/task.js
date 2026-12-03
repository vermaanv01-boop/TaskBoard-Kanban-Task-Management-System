export function parseDueDate(value) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isPastDue(value, now = new Date()) {
  const date = parseDueDate(value);
  if (!date) return false;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return date < today;
}

export function isTaskOverdue(dueDate, { isDone = false, now } = {}) {
  if (isDone) return false;
  return isPastDue(dueDate, now);
}
