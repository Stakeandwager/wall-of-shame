export const metadata = { title: "Educational resources" };

export default function LearnPage() {
  return (
    <>
      <h1>Educational resources</h1>
      <div className="notice">
        <p>
          This section is being prepared. It will include simple historical explanations, timelines,
          maps and lessons on reading sources, written for younger readers and without graphic
          images or descriptions.
        </p>
      </div>
      <h2>Fact, allegation and uncertainty</h2>
      <p>When you read about something that happened, it helps to ask three questions.</p>
      <h3>Is it a fact?</h3>
      <p>
        A fact is something that has been checked and is supported by good evidence, such as
        official records or several separate reports that agree.
      </p>
      <h3>Is it an allegation?</h3>
      <p>
        An allegation is a claim that someone did something. It might be true, but it has not been
        proved. On WOS, claims about who was responsible are marked as &ldquo;alleged&rdquo; until
        strong evidence supports them.
      </p>
      <h3>How certain is it?</h3>
      <p>
        Sometimes nobody knows exactly what happened, or exactly how many people died. Good records
        say so openly instead of guessing.
      </p>
      <h2>Reading sources</h2>
      <p>
        If ten websites repeat the same story, that is still only one source. Try to find where a
        story first came from, and whether other people checked it separately.
      </p>
      <h2>Glossary</h2>
      <dl className="incident-meta">
        <dt>Source</dt>
        <dd>
          Where a piece of information comes from, such as a report, a record or an eyewitness.
        </dd>
        <dt>Independent</dt>
        <dd>Two sources are independent if one did not simply copy the other.</dd>
        <dt>Estimate</dt>
        <dd>A careful calculation of a number that cannot be counted exactly.</dd>
        <dt>Correction</dt>
        <dd>A change made to fix a mistake. WOS keeps a list of every correction.</dd>
      </dl>
      <p className="small">
        Young readers should never try to investigate or contact anyone named in a record. If
        something you read upsets you, talk to a parent, teacher or another adult you trust.
      </p>
    </>
  );
}
