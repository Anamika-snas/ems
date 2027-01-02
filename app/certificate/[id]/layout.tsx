export const metadata = {
  title: "Certificate — EMS.MLRIT",
  description: "Check that this certificate was issued through EMS.",
  // Holds a student's name: reachable by link, not by search.
  robots: { index: false },
};

export default function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
