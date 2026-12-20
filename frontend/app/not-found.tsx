import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>Record not found</h1>
      <p>
        There is no published record at this address. It may have been withdrawn, or the WOS ID may
        be mistyped.
      </p>
      <p>
        <Link href="/search">Search the register</Link>
      </p>
    </>
  );
}
