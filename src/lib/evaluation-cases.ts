export type AppSpecEvaluationCase = {
  id: string;
  prompt: string;
  requiredFieldKeywords: string[];
};

export const appSpecEvaluationCases: AppSpecEvaluationCase[] = [
  {
    id: "customer-renewals",
    prompt: "Build a CRM for customer renewals, account owners, contract values, and renewal health.",
    requiredFieldKeywords: ["company", "owner", "value", "renewal", "status"],
  },
  {
    id: "support-queue",
    prompt: "Create a customer support queue that tracks the requester, issue, urgency, and resolution status.",
    requiredFieldKeywords: ["requester", "issue", "priority", "status"],
  },
  {
    id: "hiring-pipeline",
    prompt: "Build a hiring pipeline for candidates, open roles, interview stages, dates, and feedback.",
    requiredFieldKeywords: ["candidate", "role", "stage", "date"],
  },
  {
    id: "studio-inventory",
    prompt: "Create an inventory tracker for studio equipment, serial numbers, locations, condition, and owners.",
    requiredFieldKeywords: ["item", "serial", "location", "condition"],
  },
  {
    id: "marketing-calendar",
    prompt: "Build a marketing content calendar for campaign names, owners, channels, publishing dates, and status.",
    requiredFieldKeywords: ["campaign", "owner", "channel", "date", "status"],
  },
  {
    id: "project-risks",
    prompt: "Create a project risk register with risk descriptions, owners, severity, mitigation plans, and due dates.",
    requiredFieldKeywords: ["risk", "owner", "severity", "mitigation", "date"],
  },
  {
    id: "vendor-directory",
    prompt: "Build a vendor directory with company names, primary contacts, service categories, contract dates, and review status.",
    requiredFieldKeywords: ["vendor", "contact", "service", "date"],
  },
  {
    id: "event-registrations",
    prompt: "Create an event registration tool for attendee names, email addresses, ticket type, dietary needs, and attendance.",
    requiredFieldKeywords: ["attendee", "email", "ticket", "dietary"],
  },
  {
    id: "bug-triage",
    prompt: "Build a bug triage board with issue titles, affected products, severity, assigned engineers, and fix status.",
    requiredFieldKeywords: ["issue", "product", "severity", "assignee"],
  },
  {
    id: "expense-approvals",
    prompt: "Create an expense log with employee name, amount, cost center, submission date, and approval state.",
    requiredFieldKeywords: ["employee", "amount", "cost", "date", "status"],
  },
  {
    id: "training-courses",
    prompt: "Build an employee training tracker for course titles, learners, completion dates, scores, and progress.",
    requiredFieldKeywords: ["course", "learner", "date", "score"],
  },
  {
    id: "office-maintenance",
    prompt: "Create an office maintenance board for reported problems, room locations, requesters, contractors, and completion.",
    requiredFieldKeywords: ["issue", "location", "requester", "contractor"],
  },
  {
    id: "partner-leads",
    prompt: "Build a partner lead tracker with partner companies, prospective customers, estimated deal size, owners, and stage.",
    requiredFieldKeywords: ["partner", "customer", "value", "owner", "stage"],
  },
  {
    id: "product-feedback",
    prompt: "Create a product feedback inbox for customer names, feedback summaries, feature areas, impact, and follow-up.",
    requiredFieldKeywords: ["customer", "feedback", "feature", "impact"],
  },
  {
    id: "equipment-checkout",
    prompt: "Build an equipment checkout log with gear, borrower, checkout date, return date, and returned status.",
    requiredFieldKeywords: ["equipment", "borrower", "checkout", "return"],
  },
  {
    id: "quality-inspections",
    prompt: "Create a quality inspection tracker with inspected items, inspectors, result status, defect notes, and inspection dates.",
    requiredFieldKeywords: ["item", "inspector", "status", "defect", "date"],
  },
  {
    id: "sales-opportunities",
    prompt: "Build a sales pipeline with prospect companies, opportunity value, close dates, responsible owners, and stage.",
    requiredFieldKeywords: ["company", "value", "date", "owner", "stage"],
  },
  {
    id: "leave-requests",
    prompt: "Create a leave request tracker with employee names, leave type, start and end dates, manager, and decision.",
    requiredFieldKeywords: ["employee", "type", "date", "manager", "status"],
  },
  {
    id: "research-library",
    prompt: "Build a research library for paper titles, authors, topics, publication dates, and review notes.",
    requiredFieldKeywords: ["title", "author", "topic", "date"],
  },
  {
    id: "client-onboarding",
    prompt: "Create a client onboarding checklist with client names, onboarding owners, kickoff dates, milestones, and progress.",
    requiredFieldKeywords: ["client", "owner", "date", "milestone", "status"],
  },
];

export function scoreAppSpecCase(
  requiredFieldKeywords: string[],
  fields: Array<{ key: string; label: string }>,
) {
  const availableFields = fields.map((field) =>
    `${field.key} ${field.label}`.toLowerCase().replaceAll("_", " "),
  );
  return requiredFieldKeywords.filter((keyword) =>
    availableFields.some((field) => field.includes(keyword)),
  );
}
