"use server";

import { redirect } from "next/navigation";
import {
  createSubmission,
  respondToInformationRequest,
  withdrawSubmission,
  WosError,
} from "@wos/backend";
import { db, visibility } from "@/lib/server";

export interface FormState {
  error?: string;
}

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : undefined;
};

function collectSources(f: FormData) {
  const out = [];
  for (let n = 0; n < 3; n++) {
    const title = str(f, `source_${n}_title`)?.trim();
    if (!title) continue;
    out.push({
      title,
      publisher: str(f, `source_${n}_publisher`),
      url: str(f, `source_${n}_url`),
      source_type: str(f, `source_${n}_type`) || "other",
      published_on: str(f, `source_${n}_date`),
    });
  }
  return out;
}

export async function submitAction(_prev: FormState, f: FormData): Promise<FormState> {
  const kind = str(f, "kind");
  const common = {
    contact: str(f, "contact"),
    confirms_adult: f.get("confirms_adult") === "on",
    website: str(f, "website"),
    sources: collectSources(f),
  };
  let input: Record<string, unknown>;
  if (kind === "new_incident") {
    input = {
      kind,
      title: str(f, "title"),
      cause_slug: str(f, "cause_slug"),
      date_start: str(f, "date_start"),
      date_end: str(f, "date_end"),
      country_code: str(f, "country_code"),
      location: str(f, "location"),
      description: str(f, "description"),
      casualty_information: str(f, "casualty_information"),
      responsibility_information: str(f, "responsibility_information"),
      ...common,
    };
  } else {
    const proposed: Record<string, string> = {};
    for (const k of [
      "title",
      "location",
      "description",
      "date_start",
      "date_end",
      "casualty_uncertainty",
    ]) {
      const v = str(f, `proposed_${k}`)?.trim();
      if (v) proposed[k] = v;
    }
    input = {
      kind,
      incident_wos_id: str(f, "incident_wos_id"),
      message: str(f, "message"),
      proposed_changes: proposed,
      ...common,
    };
  }

  let reference: string;
  try {
    ({ reference } = await createSubmission(db(), input, visibility()));
  } catch (e) {
    if (e instanceof WosError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Your submission was not saved. Please try again." };
  }
  redirect(`/submit/received?ref=${encodeURIComponent(reference)}`);
}

export async function respondAction(_prev: FormState, f: FormData): Promise<FormState> {
  const ref = str(f, "ref") ?? "";
  try {
    await respondToInformationRequest(db(), ref, str(f, "message") ?? "");
  } catch (e) {
    if (e instanceof WosError) return { error: e.message };
    throw e;
  }
  redirect(`/submit/status?ref=${encodeURIComponent(ref)}&updated=1`);
}

export async function withdrawAction(f: FormData): Promise<void> {
  const ref = str(f, "ref") ?? "";
  try {
    await withdrawSubmission(db(), ref);
  } catch (e) {
    if (!(e instanceof WosError)) throw e;
  }
  redirect(`/submit/status?ref=${encodeURIComponent(ref)}`);
}
