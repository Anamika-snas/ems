import { redirect } from "next/navigation";

/** Creating an event starts from the dialog on the club home page. */
export default function CreateEventRedirect() {
  redirect("/club?new=1");
}
