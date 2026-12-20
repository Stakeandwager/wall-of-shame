import Link from "next/link";

export const metadata = { title: "Submission received" };

export default async function ReceivedPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  return (
    <>
      <h1>Thank you. Your submission has been received.</h1>
      <div className="success">
        <p>
          Your reference: <strong className="mono">{ref}</strong>
        </p>
      </div>
      <p>
        Keep this reference. It is the only way to check the status of your submission or answer an
        editor&rsquo;s questions, because WOS does not require an account.
      </p>
      <p>Your submission is now in the private editorial queue. Nothing has been published.</p>
      <p>
        <Link href={`/submit/status?ref=${encodeURIComponent(ref ?? "")}`}>Check status</Link> ·{" "}
        <Link href="/">Return to WOS</Link>
      </p>
    </>
  );
}
