/**
 * lib/excel/council-workbook.ts
 *
 * Excel template for a club's Student Council and Faculty Council lists:
 * download it (current members already filled in), edit it, upload it back.
 * Browser only: the xlsx libraries are imported on demand.
 *
 * Header titles are matched loosely, so "E-mail" or "Experience (years)"
 * still work and columns may be reordered.
 */

import type { Row as WriteRow } from "write-excel-file/browser";

export type CouncilKind = "student" | "faculty";

type Field = {
  key: string;
  title: string;
  /** Normalised header prefixes that map to this field. */
  aliases: string[];
  required?: boolean;
  number?: boolean;
  width: number;
};

const STUDENT_FIELDS: Field[] = [
  {
    key: "role",
    title: "Role",
    aliases: ["role", "position"],
    required: true,
    width: 20,
  },
  {
    key: "name",
    title: "Name",
    aliases: ["name", "fullname"],
    required: true,
    width: 26,
  },
  {
    key: "email",
    title: "Email",
    aliases: ["email", "mail"],
    required: true,
    width: 30,
  },
  {
    key: "discipline",
    title: "Discipline",
    aliases: ["discipline", "branch"],
    width: 16,
  },
  {
    key: "semester",
    title: "Semester",
    aliases: ["semester", "sem"],
    width: 10,
  },
  { key: "stream", title: "Stream", aliases: ["stream"], width: 14 },
  { key: "year", title: "Year", aliases: ["year"], number: true, width: 8 },
  {
    key: "association_with",
    title: "Association",
    aliases: ["association"],
    width: 22,
  },
];

const FACULTY_FIELDS: Field[] = [
  {
    key: "role",
    title: "Role",
    aliases: ["role", "position"],
    required: true,
    width: 20,
  },
  {
    key: "name",
    title: "Name",
    aliases: ["name", "fullname"],
    required: true,
    width: 26,
  },
  {
    key: "phone",
    title: "Phone",
    aliases: ["phone", "mobile", "contact"],
    required: true,
    width: 16,
  },
  {
    key: "email",
    title: "Email",
    aliases: ["email", "mail"],
    required: true,
    width: 30,
  },
  {
    key: "department",
    title: "Department",
    aliases: ["department", "dept"],
    width: 18,
  },
  {
    key: "designation",
    title: "Designation",
    aliases: ["designation"],
    width: 22,
  },
  {
    key: "qualification",
    title: "Qualification",
    aliases: ["qualification"],
    width: 18,
  },
  {
    key: "experience",
    title: "Experience (years)",
    aliases: ["experience", "exp"],
    number: true,
    width: 18,
  },
];

export const COUNCIL_FIELDS: Record<CouncilKind, Field[]> = {
  student: STUDENT_FIELDS,
  faculty: FACULTY_FIELDS,
};

const SHEET: Record<CouncilKind, string> = {
  student: "Student Council",
  faculty: "Faculty Council",
};

export type CouncilRow = Record<string, string | number | null>;
export type ParsedCouncil = { rows: CouncilRow[]; errors: string[] };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const text = (v: unknown) =>
  v === null || v === undefined ? "" : String(v).trim();

/**
 * Turns sheet rows (header + data) into council rows. Blank rows are
 * skipped; rows with a missing required value or a bad email/number are
 * reported in `errors` (with their Excel row number) and left out.
 */
export function parseCouncilRows(
  kind: CouncilKind,
  data: unknown[][]
): ParsedCouncil {
  const fields = COUNCIL_FIELDS[kind];
  const errors: string[] = [];
  const rows: CouncilRow[] = [];

  // Header: first row (of the first 5) that has a Name column.
  let headerAt = -1;
  let header: string[] = [];
  for (let i = 0; i < Math.min(5, data.length); i++) {
    const h = (data[i] ?? []).map((c) => norm(text(c)));
    if (h.some((c) => c === "name" || c === "fullname")) {
      headerAt = i;
      header = h;
      break;
    }
  }
  if (headerAt === -1) {
    return {
      rows,
      errors: [
        "No header row found. Keep the template's header row (Role, Name, Email…).",
      ],
    };
  }

  const colOf = new Map<string, number>();
  for (const f of fields) {
    const idx = header.findIndex((h) => f.aliases.some((a) => h.startsWith(a)));
    if (idx !== -1) colOf.set(f.key, idx);
    else if (f.required) errors.push(`Missing column "${f.title}".`);
  }
  if (errors.length) return { rows, errors };

  const seen = new Set<string>();
  for (let i = headerAt + 1; i < data.length; i++) {
    const raw = data[i] ?? [];
    const line = i + 1; // Excel row number
    const cells = fields.map((f) =>
      colOf.has(f.key) ? text(raw[colOf.get(f.key)!]) : ""
    );
    if (cells.every((c) => c === "")) continue;

    const row: CouncilRow = {};
    const problems: string[] = [];
    fields.forEach((f, j) => {
      const v = cells[j];
      if (!v) {
        if (f.required) problems.push(`${f.title} is empty`);
        row[f.key] = null;
      } else if (f.number) {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0)
          problems.push(`${f.title} must be a whole number`);
        row[f.key] = Number.isInteger(n) ? n : null;
      } else {
        row[f.key] = v;
      }
    });
    const email = typeof row.email === "string" ? row.email.toLowerCase() : "";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      problems.push("Email is not valid");
    if (email) {
      if (seen.has(email)) problems.push("Email appears twice in the file");
      seen.add(email);
      row.email = email;
    }

    if (problems.length) errors.push(`Row ${line}: ${problems.join(", ")}.`);
    else rows.push(row);
  }
  return { rows, errors };
}

export async function readCouncilFile(
  kind: CouncilKind,
  file: File
): Promise<ParsedCouncil> {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const sheets = (await readXlsxFile(file)) as {
    sheet: string;
    data: unknown[][];
  }[];
  // Prefer the sheet named after this council; else the first sheet.
  const sheet =
    sheets.find((s) => norm(s.sheet) === norm(SHEET[kind])) ?? sheets[0];
  if (!sheet) return { rows: [], errors: ["The file has no sheets."] };
  return parseCouncilRows(kind, sheet.data);
}

const HEAD = { fontWeight: "bold" as const, backgroundColor: "#EDE7FF" };

/** Template with the current members filled in, plus a short how-to. */
export async function downloadCouncilTemplate(
  kind: CouncilKind,
  members: Record<string, unknown>[]
) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const fields = COUNCIL_FIELDS[kind];
  const data: WriteRow[] = [
    fields.map((f) => ({
      value: f.required ? `${f.title} *` : f.title,
      ...HEAD,
    })),
    ...members.map(
      (m) =>
        fields.map((f) => {
          const v = m[f.key];
          return v === null || v === undefined
            ? ""
            : f.number
              ? Number(v)
              : String(v);
        }) as WriteRow
    ),
  ];
  const help: WriteRow[] = [
    [{ value: `${SHEET[kind]} template`, fontWeight: "bold" }],
    [""],
    ["One row per member. Columns marked * are required."],
    ["Keep the header row. You can add, edit or reorder rows."],
    ["On import, a row whose Email matches an existing member updates"],
    ["that member; other rows are added. Nobody is deleted."],
    ...(kind === "student"
      ? [["Year is a number (1, 2, 3 or 4)."] as WriteRow]
      : [["Experience is a whole number of years."] as WriteRow]),
  ];
  await writeXlsxFile([
    {
      sheet: SHEET[kind],
      data,
      columns: fields.map((f) => ({ width: f.width })),
      stickyRowsCount: 1,
    },
    { sheet: "How to fill", data: help, columns: [{ width: 70 }] },
  ]).toFile(`${kind}-council-template.xlsx`);
}
