const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Formats a stored YYYY-MM-DD date at the stated precision, without time-zone shifts. */
export function formatDate(d: string | null, precision = "day"): string {
  if (!d) return "Date unknown";
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  switch (precision) {
    case "year":
      return String(y);
    case "month":
      return `${MONTHS[m - 1]} ${y}`;
    case "decade":
      return `${Math.floor(y / 10) * 10}s`;
    case "century":
      return `${Math.floor(y / 100) + 1}th century`;
    case "approximate":
      return `c. ${y}`;
    case "unknown":
      return "Date unknown";
    default:
      return `${day} ${MONTHS[m - 1]} ${y}`;
  }
}

export function formatDateRange(
  start: string | null,
  end: string | null,
  precision: string,
): string {
  const a = formatDate(start, precision);
  if (!end || end === start) return a;
  return `${a} – ${formatDate(end, precision)}`;
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

export const SOURCE_TYPE_LABELS: Record<string, string> = {
  news_report: "News report",
  official_report: "Official report",
  court_judgment: "Court judgment",
  inquiry_finding: "Inquiry finding",
  ngo_report: "NGO report",
  academic: "Academic study",
  eyewitness: "Eyewitness account",
  archive: "Archive record",
  other: "Other",
};

export const ATTRIBUTION_STATUS: Record<string, { label: string; meaning: string }> = {
  established: {
    label: "Established",
    meaning:
      "Responsibility is supported by strong independent evidence or an authoritative finding, as judged by a senior WOS editor.",
  },
  alleged: { label: "Alleged", meaning: "A source makes this claim. It has not been established." },
  disputed: { label: "Disputed", meaning: "Credible sources disagree about this claim." },
  unresolved: { label: "Unresolved", meaning: "Responsibility is not known." },
  rejected: {
    label: "Rejected or corrected",
    meaning: "WOS editors examined this claim and found that the evidence does not support it.",
  },
};
