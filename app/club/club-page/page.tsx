"use client";

import { useSession } from "next-auth/react";
import { ClubPageEditor } from "@/components/organizer/ClubPageEditor";

/** The club edits its public page (/clubs/<name>) with a live preview. */
export default function ClubPageEditorPage() {
  const { data: session } = useSession();
  const clubId = session?.user?.id;
  return (
    <div className="md:p-6">
      {clubId ? (
        <ClubPageEditor clubId={clubId} />
      ) : (
        <p className="py-16 text-center text-sm text-neutral-600 dark:text-neutral-400">
          Loading…
        </p>
      )}
    </div>
  );
}
