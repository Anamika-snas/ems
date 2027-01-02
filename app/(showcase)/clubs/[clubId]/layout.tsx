type Props = { params: Promise<{ clubId: string }> };

/** The address holds the club's name, so the title needs no request. */
export async function generateMetadata({ params }: Props) {
  let name = "Club";
  try {
    name = decodeURIComponent((await params).clubId).slice(0, 80);
  } catch {
    // A broken address; the page itself says the club was not found.
  }
  return {
    title: `${name} — EMS.MLRIT`,
    description: `Events, members and how to join ${name} at MLRIT.`,
  };
}

export default function ClubLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
