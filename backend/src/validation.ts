import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
  .refine((s) => !Number.isNaN(Date.parse(s)), "Not a valid date");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const SOURCE_TYPES = [
  "news_report",
  "official_report",
  "court_judgment",
  "inquiry_finding",
  "ngo_report",
  "academic",
  "eyewitness",
  "archive",
  "other",
] as const;

export const submittedSourceSchema = z.object({
  title: z.string().trim().min(3).max(500),
  publisher: optionalText(300),
  url: z
    .string()
    .trim()
    .max(2000)
    .url()
    .refine((u) => /^https?:\/\//.test(u), "Only http(s) links")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  source_type: z.enum(SOURCE_TYPES).default("other"),
  published_on: isoDate.optional().or(z.literal("").transform(() => undefined)),
});

/** Fields of a published incident that a submission may propose changing. */
export const proposedChangesSchema = z
  .object({
    title: z.string().trim().min(3).max(300).optional(),
    description: z.string().trim().max(20000).optional(),
    location: z.string().trim().max(300).optional(),
    date_start: isoDate.optional(),
    date_end: isoDate.optional(),
    casualty_uncertainty: z.string().trim().max(5000).optional(),
  })
  .strict();

const common = {
  // Contact details are optional and always private. Anonymous submissions are allowed.
  contact: optionalText(320),
  // Participation in submissions is limited to adults (see docs/safeguarding.md).
  confirms_adult: z.literal(true, { message: "You must confirm you are 18 or older to submit" }),
  // Honeypot: real visitors never fill this hidden field.
  website: z.string().max(0, "Submission rejected").optional(),
};

export const newIncidentSubmissionSchema = z.object({
  kind: z.literal("new_incident"),
  title: z.string().trim().min(3).max(300),
  cause_slug: optionalText(80),
  date_start: isoDate.optional().or(z.literal("").transform(() => undefined)),
  date_end: isoDate.optional().or(z.literal("").transform(() => undefined)),
  country_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Use a two-letter country code")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  location: optionalText(300),
  description: z.string().trim().min(10).max(20000),
  casualty_information: optionalText(5000),
  // Never required: submitters are not forced to name anyone.
  responsibility_information: optionalText(5000),
  sources: z.array(submittedSourceSchema).max(20).default([]),
  ...common,
});

export const incidentFeedbackSubmissionSchema = z.object({
  kind: z.enum(["additional_information", "correction"]),
  incident_wos_id: z
    .string()
    .trim()
    .regex(/^WOS-(DEMO-)?I-\d{6}$/),
  message: z.string().trim().min(10).max(20000),
  proposed_changes: proposedChangesSchema.default({}),
  sources: z.array(submittedSourceSchema).max(20).default([]),
  ...common,
});

export const submissionSchema = z.discriminatedUnion("kind", [
  newIncidentSubmissionSchema,
  incidentFeedbackSubmissionSchema,
]);

export type SubmissionInput = z.input<typeof submissionSchema>;
export type ParsedSubmission = z.output<typeof submissionSchema>;
export type ProposedChanges = z.output<typeof proposedChangesSchema>;
export type SubmittedSource = z.output<typeof submittedSourceSchema>;
