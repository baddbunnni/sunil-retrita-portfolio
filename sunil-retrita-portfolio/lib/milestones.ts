export type MilestoneKind = "Education" | "Work" | "Leadership" | "Award";

export type Milestone = {
  /** Short station name shown on the map */
  stop: string;
  /** Date as shown to visitors: only as precise as we actually know */
  when: string;
  title: string;
  org: string;
  kind: MilestoneKind;
  href?: string;
};

// In date order. The map spaces stations evenly, like a transit map, so dense years stay readable.
export const milestones: Milestone[] = [
  { stop: "BA Business", when: "2018", title: "BA (Hons) Business Management", org: "Manchester Metropolitan University", kind: "Education", href: "#track-record" },
  { stop: "Indian Society", when: "Feb 2019", title: "Co-founder and Vice President, Indian Society", org: "University of Worcester", kind: "Leadership", href: "#track-record" },
  { stop: "Southco", when: "Jan 2020", title: "Finance Intern", org: "Southco Inc. · SAP environment", kind: "Work", href: "#track-record" },
  { stop: "Responsible Futures", when: "Apr 2020", title: "Responsible Futures Student Auditor", org: "NUS and SOS-UK · University of Worcester", kind: "Award", href: "#recognition" },
  { stop: "MBA", when: "2020", title: "Master of Business Administration", org: "University of Worcester", kind: "Education", href: "#track-record" },
  { stop: "CIMA", when: "Sep 2022", title: "CIMA Certificate in Business Accounting", org: "Chartered Institute of Management Accountants", kind: "Education", href: "#track-record" },
  { stop: "Solutions Technician", when: "Jan 2025", title: "Business Solutions Technician", org: "Current role", kind: "Work", href: "#track-record" },
  { stop: "MSc AI", when: "Sep 2026", title: "MSc Artificial Intelligence", org: "Birmingham City University", kind: "Education", href: "#track-record" },
  { stop: "FutureBite", when: "Oct 2026", title: "Third place, FutureBite Hackathon", org: "Mondelēz and the Food and Drink Federation", kind: "Award", href: "/projects/futurebite-hackathon" },
  { stop: "PG President", when: "Nov 2026", title: "President, BCU Postgraduate Society", org: "Birmingham City University", kind: "Leadership", href: "#track-record" },
  { stop: "Graduate+ Bronze", when: "Nov 2026", title: "Graduate+ Bronze Award", org: "Birmingham City University", kind: "Award", href: "#recognition" }
];

export const kinds: MilestoneKind[] = ["Education", "Work", "Leadership", "Award"];

export const kindColour: Record<MilestoneKind, string> = {
  Education: "#6387ff",
  Work: "#8be2ff",
  Leadership: "#b19aff",
  Award: "#f5c46b"
};

export const lineName: Record<MilestoneKind, string> = {
  Education: "Education line",
  Work: "Work line",
  Leadership: "Leadership line",
  Award: "Awards line"
};
