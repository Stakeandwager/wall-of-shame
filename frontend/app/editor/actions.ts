"use server";

import { redirect } from "next/navigation";
import {
  acceptSubmission,
  createActor,
  createAttribution,
  publishIncident,
  recordCasualtyFigure,
  rejectSubmission,
  requestMoreInformation,
  reviewSource,
  setAttributionStatus,
  startReview,
  withdrawIncident,
  WosError,
  type ActorInput,
} from "@wos/backend";
import { db } from "@/lib/server";
import { devSignIn, requireEditor, signOut } from "@/lib/auth";

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : "";
};

/** Runs an editorial action, then returns to `back` with a message or the error text. */
async function run(back: string, fn: () => Promise<unknown>, ok: string): Promise<never> {
  let target = `${back}${back.includes("?") ? "&" : "?"}msg=${encodeURIComponent(ok)}`;
  try {
    await fn();
  } catch (e) {
    if (!(e instanceof WosError)) throw e;
    target = `${back}${back.includes("?") ? "&" : "?"}err=${encodeURIComponent(e.message)}`;
  }
  redirect(target);
}

export async function signInAction(f: FormData): Promise<void> {
  const ok = await devSignIn(str(f, "token"));
  redirect(ok ? "/editor" : "/editor/sign-in?err=1");
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/editor/sign-in");
}

// --- Submissions -----------------------------------------------------------

export async function startReviewAction(f: FormData) {
  const editor = await requireEditor();
  const id = str(f, "id");
  await run(`/editor/submissions/${id}`, () => startReview(db(), editor, id), "Review started.");
}

export async function requestInfoAction(f: FormData) {
  const editor = await requireEditor();
  const id = str(f, "id");
  await run(
    `/editor/submissions/${id}`,
    () => requestMoreInformation(db(), editor, id, str(f, "note")),
    "Request sent to the submitter.",
  );
}

export async function rejectAction(f: FormData) {
  const editor = await requireEditor();
  const id = str(f, "id");
  await run(
    `/editor/submissions/${id}`,
    () => rejectSubmission(db(), editor, id, str(f, "note")),
    "Submission rejected.",
  );
}

export async function acceptAction(f: FormData) {
  const editor = await requireEditor();
  const id = str(f, "id");
  const approvedChanges: Record<string, string> = {};
  for (const k of [
    "title",
    "location",
    "description",
    "date_start",
    "date_end",
    "casualty_uncertainty",
  ]) {
    if (f.get(`apply_${k}`) === "on") approvedChanges[k] = str(f, `change_${k}`).trim();
  }
  const acceptedSourceIndexes = f.getAll("accept_source").map((v) => Number(v));
  let incidentId = "";
  let ok = true;
  let err = "";
  try {
    ({ incidentId } = await acceptSubmission(db(), editor, id, {
      note: str(f, "note"),
      approvedChanges,
      acceptedSourceIndexes,
      causeSlug: str(f, "cause_slug") || undefined,
    }));
  } catch (e) {
    if (!(e instanceof WosError)) throw e;
    ok = false;
    err = e.message;
  }
  redirect(
    ok
      ? `/editor/incidents/${incidentId}?msg=${encodeURIComponent("Submission accepted.")}`
      : `/editor/submissions/${id}?err=${encodeURIComponent(err)}`,
  );
}

// --- Incidents -------------------------------------------------------------

export async function reviewSourceAction(f: FormData) {
  const editor = await requireEditor();
  const incidentId = str(f, "incident_id");
  await run(
    `/editor/incidents/${incidentId}`,
    () =>
      reviewSource(db(), editor, str(f, "source_id"), {
        accept: str(f, "decision") === "accept",
        note: str(f, "note"),
        isAuthoritativeFinding: f.get("authoritative") === "on",
        supportsIncidentFacts: f.get("supports_incident_facts") === "on",
        repeatsSourceIds: f.getAll("repeats").map(String).filter(Boolean),
      }),
    "Source reviewed.",
  );
}

export async function casualtyAction(f: FormData) {
  const editor = await requireEditor();
  const incidentId = str(f, "incident_id");
  const kind = str(f, "kind") as "confirmed" | "estimated" | "reported" | "disputed";
  const low = Number(str(f, "low"));
  const high = kind === "confirmed" ? low : Number(str(f, "high") || str(f, "low"));
  await run(
    `/editor/incidents/${incidentId}`,
    () =>
      recordCasualtyFigure(db(), editor, {
        incidentId,
        kind,
        figureLow: low,
        figureHigh: high,
        includesMissing: f.get("includes_missing") === "on",
        evidenceSourceId: str(f, "source_id"),
        uncertaintyNote: str(f, "note"),
      }),
    "Casualty figure recorded.",
  );
}

export async function attributionAction(f: FormData) {
  const editor = await requireEditor();
  const incidentId = str(f, "incident_id");
  const isDemonstration = str(f, "is_demonstration") === "true";
  await run(
    `/editor/incidents/${incidentId}`,
    async () => {
      let actorId = str(f, "actor_id");
      if (!actorId) {
        const actor = await createActor(
          db(),
          editor,
          {
            name: str(f, "actor_name"),
            actorType: str(f, "actor_type") as ActorInput["actorType"],
            description: str(f, "actor_description"),
            isLivingPerson: f.get("living") === "on",
          },
          { isDemonstration },
        );
        actorId = actor.id;
      }
      await createAttribution(db(), editor, {
        incidentId,
        actorId,
        role: str(f, "role"),
        sourceIds: f.getAll("source").map(String),
        note: str(f, "note"),
      });
    },
    "Responsibility claim recorded as alleged.",
  );
}

export async function attributionStatusAction(f: FormData) {
  const editor = await requireEditor();
  const incidentId = str(f, "incident_id");
  await run(
    `/editor/incidents/${incidentId}`,
    () =>
      setAttributionStatus(
        db(),
        editor,
        str(f, "attribution_id"),
        str(f, "status") as "established" | "alleged" | "disputed" | "unresolved" | "rejected",
        str(f, "explanation"),
      ),
    "Responsibility status changed.",
  );
}

export async function publishAction(f: FormData) {
  const editor = await requireEditor();
  const incidentId = str(f, "incident_id");
  await run(
    `/editor/incidents/${incidentId}`,
    () => publishIncident(db(), editor, incidentId, str(f, "note")),
    "Published.",
  );
}

export async function withdrawAction(f: FormData) {
  const editor = await requireEditor();
  const incidentId = str(f, "incident_id");
  await run(
    `/editor/incidents/${incidentId}`,
    () => withdrawIncident(db(), editor, incidentId, str(f, "note")),
    "Withdrawn.",
  );
}
