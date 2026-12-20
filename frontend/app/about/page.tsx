export const metadata = { title: "About WOS" };

export default function AboutPage() {
  return (
    <>
      <h1>About WOS</h1>
      <p className="principle">
        Every death deserves a record. Every attribution deserves evidence.
      </p>
      <p>
        WOS — Wall of Shame — is a public international record of human deaths, the events that
        caused them, documented responsibility where it is established, and the evidence supporting
        every claim.
      </p>
      <h2>What WOS is not</h2>
      <ul>
        <li>Not a social network, a voting platform, a leaderboard or a game.</li>
        <li>Not a news aggregation website.</li>
        <li>
          Not a platform for automatically declaring people guilty. Accusations without supporting
          evidence are not published.
        </li>
      </ul>
      <h2>Empty sections</h2>
      <p>
        WOS does not invent records, totals or activity to look complete. Where a section is empty,
        research is underway.
      </p>
      <h2>Ownership</h2>
      <p>
        WOS is owned and directed by its founder, who holds final editorial authority. The product
        architecture and software were developed with AI assistance (ChatGPT by OpenAI, and Claude
        by Anthropic). This describes assistance only; it is not a human partnership, legal
        authorship or independent verification.
      </p>
    </>
  );
}
