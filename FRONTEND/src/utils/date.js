// Today's date as YYYY-MM-DD in the user's own time zone (toISOString would use UTC,
// which is still "yesterday" in India before 5:30 AM).
export const localToday = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
