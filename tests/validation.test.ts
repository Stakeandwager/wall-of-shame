import { describe, expect, it } from "vitest";
import { submissionSchema } from "../backend/src/validation";
import { fixtureSubmission } from "./helpers";

describe("submission validation", () => {
  it("accepts incomplete information and never requires naming anyone responsible", () => {
    const r = submissionSchema.safeParse({
      kind: "new_incident",
      title: "Unknown event",
      description: "Details are still unknown at this time.",
      confirms_adult: true,
    });
    expect(r.success).toBe(true);
  });

  it("allows anonymous submissions", () => {
    const r = submissionSchema.safeParse(fixtureSubmission());
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.contact).toBeUndefined();
  });

  it("requires adult confirmation", () => {
    expect(submissionSchema.safeParse(fixtureSubmission({ confirms_adult: false })).success).toBe(
      false,
    );
  });

  it("rejects bot-filled honeypot fields", () => {
    expect(submissionSchema.safeParse(fixtureSubmission({ website: "spam" })).success).toBe(false);
  });

  it("rejects non-http source links", () => {
    const bad = fixtureSubmission({ sources: [{ title: "x source", url: "javascript:alert(1)" }] });
    expect(submissionSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects proposed changes to fields that submissions cannot change", () => {
    const r = submissionSchema.safeParse({
      kind: "correction",
      incident_wos_id: "WOS-I-000001",
      message: "Please change the status of this.",
      proposed_changes: { publication_status: "published" },
      confirms_adult: true,
    });
    expect(r.success).toBe(false);
  });
});
