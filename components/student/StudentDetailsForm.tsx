"use client";

import type { StudentProfile } from "@/lib/college/student-profile";

export type DetailsInput = { name: string; section: string; phone: string };

export const detailsFrom = (p: StudentProfile | null): DetailsInput => ({
  name: p?.name ?? "",
  section: p?.section ?? "",
  phone: p?.phone ?? "",
});

/** Problems with what the student typed (same rules as the server). */
export function detailsProblem(d: DetailsInput): string | null {
  if (d.name.trim().length < 2) return "Enter your full name.";
  if (!/^[6-9]\d{9}$/.test(d.phone.trim()))
    return "Enter a 10-digit mobile number.";
  if (d.section && !/^[A-Za-z0-9]{1,5}$/.test(d.section.trim()))
    return "Section is a letter or number, like A.";
  return null;
}

/**
 * College details on a registration. Roll number, email, department,
 * branch and year come from the student's college account and can't be
 * changed here; name, section and phone are prefilled from the profile.
 */
export function StudentDetailsForm({
  profile,
  value,
  onChange,
}: {
  profile: StudentProfile;
  value: DetailsInput;
  onChange: (v: DetailsInput) => void;
}) {
  const fixed: [string, string][] = [
    ["College roll number", profile.roll_no ?? "—"],
    ["College email", profile.email],
    ["Department", profile.department ?? "—"],
    ["Branch", profile.branch ?? "—"],
    [
      "Academic year",
      profile.year_of_study ? `Year ${profile.year_of_study}` : "—",
    ],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <span className="og-label">Full name</span>
        <input
          className="og-input"
          value={value.name}
          maxLength={100}
          autoComplete="name"
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </label>
      {fixed.map(([k, v]) => (
        <div key={k}>
          <p className="og-label">{k}</p>
          <p
            className="og-input flex items-center opacity-80"
            aria-readonly
            title="From your college account"
          >
            {v}
          </p>
        </div>
      ))}
      <label>
        <span className="og-label">Section</span>
        <input
          className="og-input uppercase"
          value={value.section}
          maxLength={5}
          placeholder="A"
          onChange={(e) =>
            onChange({ ...value, section: e.target.value.toUpperCase() })
          }
        />
      </label>
      <label>
        <span className="og-label">Contact number</span>
        <input
          className="og-input"
          type="tel"
          inputMode="numeric"
          value={value.phone}
          maxLength={10}
          autoComplete="tel-national"
          placeholder="9876543210"
          onChange={(e) =>
            onChange({ ...value, phone: e.target.value.replace(/\D/g, "") })
          }
        />
      </label>
      <p className="og-sub text-xs sm:col-span-2">
        Roll number, department, branch and year come from your college email.
        Section and phone are saved to your profile for next time.
      </p>
    </div>
  );
}
