"use client";

import { useActionState } from "react";
import { submitAction, type FormState } from "./actions";

const SOURCE_TYPES: [string, string][] = [
  ["news_report", "News report"],
  ["official_report", "Official report"],
  ["court_judgment", "Court judgment"],
  ["inquiry_finding", "Inquiry finding"],
  ["ngo_report", "NGO report"],
  ["academic", "Academic study"],
  ["eyewitness", "Eyewitness account"],
  ["archive", "Archive record"],
  ["other", "Other"],
];

function Sources() {
  return (
    <fieldset>
      <legend>Sources (optional, up to three)</legend>
      <p className="small">
        Where does this information come from? Links to original reports are most useful. Do not
        upload private documents here.
      </p>
      {[0, 1, 2].map((n) => (
        <div
          key={n}
          style={{
            borderTop: n ? "1px solid var(--rule)" : undefined,
            marginTop: n ? "0.8rem" : 0,
          }}
        >
          <label htmlFor={`source_${n}_title`}>Source {n + 1}: title</label>
          <input id={`source_${n}_title`} name={`source_${n}_title`} type="text" maxLength={500} />
          <label htmlFor={`source_${n}_publisher`}>Publisher or author</label>
          <input
            id={`source_${n}_publisher`}
            name={`source_${n}_publisher`}
            type="text"
            maxLength={300}
          />
          <label htmlFor={`source_${n}_url`}>Link</label>
          <input
            id={`source_${n}_url`}
            name={`source_${n}_url`}
            type="url"
            placeholder="https://"
            maxLength={2000}
          />
          <label htmlFor={`source_${n}_type`}>Type of source</label>
          <select id={`source_${n}_type`} name={`source_${n}_type`} defaultValue="other">
            {SOURCE_TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <label htmlFor={`source_${n}_date`}>Date published</label>
          <input id={`source_${n}_date`} name={`source_${n}_date`} type="date" />
        </div>
      ))}
    </fieldset>
  );
}

function Common({ pending }: { pending: boolean }) {
  return (
    <>
      <Sources />
      <fieldset>
        <legend>About you (optional)</legend>
        <label htmlFor="contact">
          Contact email or other way to reach you
          <span className="hint">
            Optional. You may submit anonymously. Contact details are private: only WOS editors see
            them, and they are never published.
          </span>
        </label>
        <input id="contact" name="contact" type="text" maxLength={320} autoComplete="email" />
      </fieldset>
      <div className="hp" aria-hidden="true">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="check">
        <input type="checkbox" name="confirms_adult" required />
        <span>
          I am 18 or older, and I understand that an editor will review this before anything is
          published.
        </span>
      </label>
      <p>
        <button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send for review"}
        </button>
      </p>
    </>
  );
}

export function NewIncidentForm({ causes }: { causes: { slug: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitAction, {});
  return (
    <form action={action} noValidate>
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      <input type="hidden" name="kind" value="new_incident" />
      <p className="small">
        Only the title and description are required. Leave anything you do not know empty.
      </p>
      <label htmlFor="title">
        Short title <span className="hint">For example: &ldquo;Factory fire in [town]&rdquo;.</span>
      </label>
      <input id="title" name="title" type="text" required minLength={3} maxLength={300} />
      <label htmlFor="cause_slug">
        Cause category{" "}
        <span className="hint">If unsure, choose &ldquo;Other and Unknown Causes&rdquo;.</span>
      </label>
      <select id="cause_slug" name="cause_slug" defaultValue="other-and-unknown">
        {causes.map((c) => (
          <option key={c.slug} value={c.slug}>
            {c.name}
          </option>
        ))}
      </select>
      <label htmlFor="date_start">Date of incident (or first day)</label>
      <input id="date_start" name="date_start" type="date" />
      <label htmlFor="date_end">Last day, if it lasted more than one day</label>
      <input id="date_end" name="date_end" type="date" />
      <label htmlFor="country_code">
        Country <span className="hint">Two-letter code, for example GB, NG, BR.</span>
      </label>
      <input
        id="country_code"
        name="country_code"
        type="text"
        maxLength={2}
        style={{ maxWidth: "6rem" }}
      />
      <label htmlFor="location">Place</label>
      <input id="location" name="location" type="text" maxLength={300} />
      <label htmlFor="description">
        What happened <span className="hint">Describe the facts as plainly as you can.</span>
      </label>
      <textarea id="description" name="description" required minLength={10} maxLength={20000} />
      <label htmlFor="casualty_information">
        What is known about deaths{" "}
        <span className="hint">Include where each figure comes from, if you know.</span>
      </label>
      <textarea id="casualty_information" name="casualty_information" maxLength={5000} />
      <label htmlFor="responsibility_information">
        What is known about responsibility (optional)
        <span className="hint">
          You do not have to name anyone. If you do, include the evidence. Unsupported accusations
          are not published.
        </span>
      </label>
      <textarea
        id="responsibility_information"
        name="responsibility_information"
        maxLength={5000}
      />
      <Common pending={pending} />
    </form>
  );
}

export function FeedbackForm({
  incidentWosId,
  kind,
}: {
  incidentWosId: string;
  kind: "correction" | "additional_information";
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitAction, {});
  return (
    <form action={action} noValidate>
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="incident_wos_id" value={incidentWosId} />
      <label htmlFor="message">
        {kind === "correction"
          ? "What is wrong, and what is correct?"
          : "What information or evidence can you add?"}
      </label>
      <textarea id="message" name="message" required minLength={10} maxLength={20000} />
      {kind === "correction" ? (
        <fieldset>
          <legend>Proposed corrected wording (optional)</legend>
          <p className="small">
            Fill in only the parts you want changed. An editor will check them.
          </p>
          <label htmlFor="proposed_title">Title</label>
          <input id="proposed_title" name="proposed_title" type="text" maxLength={300} />
          <label htmlFor="proposed_location">Place</label>
          <input id="proposed_location" name="proposed_location" type="text" maxLength={300} />
          <label htmlFor="proposed_date_start">Date of incident</label>
          <input id="proposed_date_start" name="proposed_date_start" type="date" />
          <label htmlFor="proposed_date_end">Last day</label>
          <input id="proposed_date_end" name="proposed_date_end" type="date" />
          <label htmlFor="proposed_description">Description</label>
          <textarea id="proposed_description" name="proposed_description" maxLength={20000} />
          <label htmlFor="proposed_casualty_uncertainty">Explanation of casualty figures</label>
          <textarea
            id="proposed_casualty_uncertainty"
            name="proposed_casualty_uncertainty"
            maxLength={5000}
          />
        </fieldset>
      ) : null}
      <Common pending={pending} />
    </form>
  );
}
