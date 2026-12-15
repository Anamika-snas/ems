import { VerifyForm } from "@/components/certificates/VerifyForm";

export const metadata = {
  title: "Verify a certificate — EMS.MLRIT",
  description: "Check that a certificate was issued through EMS.",
};

export default function VerifyPage() {
  return <VerifyForm />;
}
