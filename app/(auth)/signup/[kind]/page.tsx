import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { OrganizerFrame } from "@/components/organizer/OrganizerFrame";
import { PortalSignup } from "@/components/organizer/PortalAuth";

// Only students sign up. Club accounts are made by the admin, so
// /signup/club sends people to the club login, which says so.
const KINDS = ["student"];

export function generateStaticParams() {
  return KINDS.map((kind) => ({ kind }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  return {
    title: `${kind === "club" ? "Club admin" : "Student"} signup — EMS.MLRIT`,
  };
}

/** /signup/student on the night-aurora backdrop. */
export default async function SignupPage({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  if (kind === "club") redirect("/login/club");
  if (!KINDS.includes(kind)) notFound();
  return (
    <OrganizerFrame>
      {/* useSearchParams (callbackUrl) needs a Suspense boundary. */}
      <Suspense>
        <PortalSignup />
      </Suspense>
    </OrganizerFrame>
  );
}
