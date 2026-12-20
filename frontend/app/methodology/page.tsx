import Link from "next/link";

export const metadata = { title: "Methodology" };

export default function MethodologyPage() {
  return (
    <>
      <h1>Methodology</h1>
      <p>
        WOS keeps two kinds of information apart: <strong>what happened</strong>, and{" "}
        <strong>who was responsible</strong>. A documented death does not by itself establish who
        caused it.
      </p>
      <h2>How a record is made</h2>
      <ol>
        <li>
          Anyone can submit an incident, extra evidence or a correction. Submitters do not have to
          name anyone.
        </li>
        <li>Every submission goes into a private queue. Nothing is published automatically.</li>
        <li>
          An editor reviews it, checks for duplicates, checks each source, and may ask the submitter
          for more information.
        </li>
        <li>
          An accepted new incident becomes a draft. Only a senior editor can publish it, and only
          once at least one source supporting the facts has been checked.
        </li>
        <li>
          Every change after that is listed in the record&rsquo;s correction history, with the date
          and the editor responsible.
        </li>
      </ol>
      <h2>Dates</h2>
      <p>
        WOS separates the date of the incident from the dates it was reported, submitted, reviewed,
        published and last updated. The <Link href="/daily-register">Daily Register</Link> covers
        incidents that occurred from 1 January 2027. An older incident discovered later stays in the{" "}
        <Link href="/archive">Historical Archive</Link>.
      </p>
      <h2>Deaths</h2>
      <p>
        Confirmed, estimated, reported and disputed figures are shown separately, each with its
        source and an explanation of its uncertainty. WOS never adds different estimates together or
        averages them. People who are missing are not counted as dead unless their deaths have been
        established.
      </p>
      <h2>Responsibility</h2>
      <p>
        Each responsibility claim has a status: <strong>established</strong>,{" "}
        <strong>alleged</strong>, <strong>disputed</strong>, <strong>unresolved</strong>, or{" "}
        <strong>rejected or corrected</strong>. New claims always begin as alleged. Only a senior
        editor can mark a claim as established, and only when the evidence for that specific claim
        has at least two stars. Claims about living individuals need additional senior review. One
        incident can involve several actors, and its victims are counted once.
      </p>
      <h2>Evidence</h2>
      <p>
        See <Link href="/evidence-standards">Evidence standards</Link>.
      </p>
      <h2>Categories</h2>
      <p>
        WOS does not automatically classify every killing as terrorism. Each incident is placed in
        one cause category by an editor, and the category can be corrected.
      </p>
    </>
  );
}
