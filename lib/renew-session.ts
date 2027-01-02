import { getSession, signIn } from "next-auth/react";

/** A new password ends every open session; sign this browser in again. */
export async function renewSession(password: string) {
  const email = (await getSession())?.user?.email;
  if (email) await signIn("credentials", { email, password, redirect: false });
}
