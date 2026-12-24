import { Suspense } from "react";
import { OrganizerFrame } from "@/components/organizer/OrganizerFrame";
import { PortalLogin } from "@/components/organizer/PortalAuth";

export const metadata = {
  title: "Sign in — EMS.MLRIT",
  description:
    "Sign in to EMS.MLRIT. Students, clubs and admins all use the same page.",
};

/** The one sign-in page. The account's role decides where it lands. */
export default function LoginPage() {
  return (
    <OrganizerFrame>
      {/* useSearchParams (callbackUrl) needs a Suspense boundary. */}
      <Suspense>
        <PortalLogin />
      </Suspense>
    </OrganizerFrame>
  );
}
