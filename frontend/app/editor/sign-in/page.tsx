import { devSignInAvailable } from "@/lib/auth";
import { signInAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  if (!devSignInAvailable()) {
    return (
      <>
        <h1>Editorial sign-in</h1>
        <div className="notice">
          <p>Editor sign-in is not configured for this environment.</p>
          <p>
            Production requires managed authentication, which has not been set up yet (see
            docs/deployment.md).
          </p>
        </div>
      </>
    );
  }
  return (
    <>
      <h1>Editorial sign-in</h1>
      <p className="notice">Development sign-in. This method is disabled in production.</p>
      {err ? (
        <p className="error" role="alert">
          Sign-in failed.
        </p>
      ) : null}
      <form action={signInAction}>
        <label htmlFor="token">Development editor token</label>
        <input id="token" name="token" type="password" autoComplete="off" required />
        <p>
          <button type="submit">Sign in</button>
        </p>
      </form>
    </>
  );
}
