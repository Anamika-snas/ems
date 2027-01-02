"use client";
import logger from "@/lib/logger";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useSession } from "next-auth/react";
import { supabase } from "@/lib/supabase/browserClient";
import { db } from "@/lib/data/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import {
  ImageIcon,
  Pencil,
  Trash2,
  Plus,
  Download,
  Upload,
} from "lucide-react";
import {
  downloadCouncilTemplate,
  readCouncilFile,
  type CouncilKind,
} from "@/lib/excel/council-workbook";
import { SafeImg } from "@/components/student/SafeImg";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import * as Tabs from "@radix-ui/react-tabs";
import Autoplay from "embla-carousel-autoplay";
import { useSessionLoading, useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

// Dialogs render outside the app frame, so they carry the theme themselves.
const DIALOG =
  "og min-h-0 max-h-[90dvh] overflow-y-auto border-[var(--og-line-strong)] bg-[var(--og-glass)] before:hidden";

interface EventData {
  id: string;
  hosted: string;
  banners?: {
    "1x1": string;
    "16:9": string;
    "21:9": string;
  };
}

interface ClubData {
  about?: string;
  faculty_coordinator?: string;
  faculty_coordinator_designation?: string;
  name?: string | null;
  avatar_url?: string | null;
}

interface StudentCouncilMember {
  id: string;
  club_id: string;
  role: string;
  name: string;
  email: string;
  discipline?: string | null;
  semester?: string | null;
  stream?: string | null;
  year?: number | null;
  association_with?: string | null;
}

interface FacultyCouncilMember {
  id: string;
  club_id: string;
  role: string;
  name: string;
  phone: string;
  email: string;
  department?: string | null;
  designation?: string | null;
  qualification?: string | null;
  experience?: number | null;
}

interface ProfileStats {
  selfDrivenCount: number;
  iicEventsCount: number;
  banners: string[];
}

export default function ProfilePage() {
  const { data: session } = useSession();
  const sessionUserId = session?.user?.id ?? null;
  const key = sessionUserId && `club-profile:${sessionUserId}`;
  const [profileData, setProfileData] = useSessionState<ClubData | null>(
    key,
    null
  );
  const [stats, setStats] = useSessionState<ProfileStats>(
    key && `${key}:stats`,
    {
      selfDrivenCount: 0,
      iicEventsCount: 0,
      banners: [],
    }
  );
  const [isLoading, setIsLoading] = useSessionLoading(
    key && `${key}:loading`,
    true
  );
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    about: "",
    faculty_coordinator: "",
    faculty_coordinator_designation: "",
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  // Student Council state
  const [studentCouncil, setStudentCouncil] = useSessionState<
    StudentCouncilMember[]
  >(key && `${key}:students`, []);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] =
    useState<StudentCouncilMember | null>(null);
  const [studentForm, setStudentForm] = useState({
    role: "",
    name: "",
    email: "",
    discipline: "",
    semester: "",
    stream: "",
    year: "",
    association_with: "",
  });

  // Faculty Council state
  const [facultyCouncil, setFacultyCouncil] = useSessionState<
    FacultyCouncilMember[]
  >(key && `${key}:faculty`, []);
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] =
    useState<FacultyCouncilMember | null>(null);
  const [facultyForm, setFacultyForm] = useState({
    role: "",
    name: "",
    phone: "",
    email: "",
    department: "",
    designation: "",
    qualification: "",
    experience: "",
  });

  const autoplayPlugin = useMemo(
    () => [Autoplay({ delay: 4000, stopOnInteraction: true })],
    []
  );

  const fetchProfileData = useCallback(async () => {
    try {
      setIsLoading(true);

      // Fetch club profile from public.clubs where id = sessionUserId
      const [
        { data: club, error: clubError },
        { data: events, error: eventsError },
      ] = await Promise.all([
        supabase
          .from("clubs")
          .select(
            "about, faculty_coordinator, faculty_coordinator_designation, name, avatar_url"
          )
          .eq("id", sessionUserId)
          .maybeSingle(),
        // Fetch all events for this club for stats and banners
        db
          .from("events")
          .select("id, hosted, banners")
          .eq("club_id", sessionUserId),
      ]);

      if (clubError) {
        logger.error("Error fetching club profile:", clubError);
      } else if (club) {
        setProfileData(club as ClubData);
      }

      if (eventsError) {
        logger.error("Error fetching events for stats:", eventsError);
      }

      if (events && events.length > 0) {
        // Calculate stats
        const selfDrivenEvents = (events as EventData[]).filter(
          (e) => e.hosted === "self"
        );
        const iicEvents = (events as EventData[]).filter(
          (e) => e.hosted === "iic"
        );

        // Extract 16:9 banners from self-driven events
        const bannerUrls: string[] = [];
        selfDrivenEvents.forEach((event) => {
          if (event.banners && event.banners["16:9"]) {
            bannerUrls.push(event.banners["16:9"]);
          }
        });

        setStats({
          selfDrivenCount: selfDrivenEvents.length,
          iicEventsCount: iicEvents.length,
          banners: bannerUrls,
        });
      }
    } catch (error) {
      logger.error("Error fetching profile data:", error);
    } finally {
      setIsLoading(false);
    }
  }, [sessionUserId, setIsLoading, setProfileData, setStats]);

  const openEditModal = () => {
    setEditForm({
      name: profileData?.name || session?.user?.name || "",
      about: profileData?.about || "",
      faculty_coordinator: profileData?.faculty_coordinator || "",
      faculty_coordinator_designation:
        profileData?.faculty_coordinator_designation || "",
    });
    setIsEditModalOpen(true);
  };

  const handleUpdateProfile = async () => {
    try {
      setIsUpdating(true);
      setUpdateError(null);

      if (!sessionUserId) throw new Error("Sign in again to save.");
      const name = editForm.name.trim();
      if (!name) throw new Error("Give the club a name.");

      // Update, not upsert: the club's row always exists, and an upsert would
      // need owner_id, which clubs may not send.
      const { data: saved, error } = await db
        .from("clubs")
        .update({
          name,
          about: editForm.about,
          faculty_coordinator: editForm.faculty_coordinator,
          faculty_coordinator_designation:
            editForm.faculty_coordinator_designation,
        })
        .eq("id", sessionUserId)
        .select("id");

      if (error) {
        setUpdateError(error.message);
        return;
      }
      if (!saved?.length) throw new Error("Couldn't find your club to update.");

      // Update local state
      setProfileData({
        ...profileData,
        name,
        about: editForm.about,
        faculty_coordinator: editForm.faculty_coordinator,
        faculty_coordinator_designation:
          editForm.faculty_coordinator_designation,
      });

      setIsEditModalOpen(false);
    } catch (error: unknown) {
      setUpdateError(
        error instanceof Error ? error.message : "Failed to update profile"
      );
    } finally {
      setIsUpdating(false);
    }
  };

  // Student Council functions
  const fetchStudentCouncil = useCallback(async () => {
    const { data, error } = await db
      .from("student_council")
      .select("*")
      .eq("club_id", sessionUserId);

    if (error) {
      logger.error("Error fetching student council:", error);
    } else {
      setStudentCouncil(data || []);
    }
  }, [sessionUserId, setStudentCouncil]);

  const openStudentModal = (member?: StudentCouncilMember) => {
    if (member) {
      setEditingStudent(member);
      setStudentForm({
        role: member.role,
        name: member.name,
        email: member.email,
        discipline: member.discipline || "",
        semester: member.semester || "",
        stream: member.stream || "",
        year: member.year?.toString() || "",
        association_with: member.association_with || "",
      });
    } else {
      setEditingStudent(null);
      setStudentForm({
        role: "",
        name: "",
        email: "",
        discipline: "",
        semester: "",
        stream: "",
        year: "",
        association_with: "",
      });
    }
    setIsStudentModalOpen(true);
  };

  const handleSaveStudent = async () => {
    try {
      setIsUpdating(true);
      const studentData: Omit<StudentCouncilMember, "id"> & { id?: string } = {
        club_id: sessionUserId!,
        role: studentForm.role,
        name: studentForm.name,
        email: studentForm.email,
        discipline: studentForm.discipline || null,
        semester: studentForm.semester || null,
        stream: studentForm.stream || null,
        year: studentForm.year ? parseInt(studentForm.year) : null,
        association_with: studentForm.association_with || null,
      };

      if (editingStudent) {
        studentData.id = editingStudent.id;
      }

      const { error } = await db.from("student_council").upsert(studentData);

      if (error) throw error;

      await fetchStudentCouncil();
      setIsStudentModalOpen(false);
    } catch (error: unknown) {
      logger.error(
        "Error saving student:",
        error instanceof Error ? error.message : error
      );
      setUpdateError(
        error instanceof Error ? error.message : "Failed to save member"
      );
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    if (!confirm("Are you sure you want to delete this member?")) return;

    try {
      const { error } = await db.from("student_council").delete().eq("id", id);

      if (error) throw error;

      await fetchStudentCouncil();
    } catch (error: unknown) {
      logger.error(
        "Error deleting student:",
        error instanceof Error ? error.message : error
      );
      alert("Failed to delete member");
    }
  };

  // Faculty Council functions
  const fetchFacultyCouncil = useCallback(async () => {
    const { data, error } = await db
      .from("faculty_council")
      .select("*")
      .eq("club_id", sessionUserId);

    if (error) {
      logger.error("Error fetching faculty council:", error);
    } else {
      setFacultyCouncil(data || []);
    }
  }, [sessionUserId, setFacultyCouncil]);

  useEffect(() => {
    if (!sessionUserId) return;

    fetchProfileData();

    fetchStudentCouncil();

    fetchFacultyCouncil();
  }, [
    sessionUserId,
    fetchProfileData,
    fetchStudentCouncil,
    fetchFacultyCouncil,
  ]);

  const openFacultyModal = (member?: FacultyCouncilMember) => {
    if (member) {
      setEditingFaculty(member);
      setFacultyForm({
        role: member.role,
        name: member.name,
        phone: member.phone,
        email: member.email,
        department: member.department || "",
        designation: member.designation || "",
        qualification: member.qualification || "",
        experience: member.experience?.toString() || "",
      });
    } else {
      setEditingFaculty(null);
      setFacultyForm({
        role: "",
        name: "",
        phone: "",
        email: "",
        department: "",
        designation: "",
        qualification: "",
        experience: "",
      });
    }
    setIsFacultyModalOpen(true);
  };

  const handleSaveFaculty = async () => {
    try {
      setIsUpdating(true);
      const facultyData: Omit<FacultyCouncilMember, "id"> & { id?: string } = {
        club_id: sessionUserId!,
        role: facultyForm.role,
        name: facultyForm.name,
        phone: facultyForm.phone,
        email: facultyForm.email,
        department: facultyForm.department || null,
        designation: facultyForm.designation || null,
        qualification: facultyForm.qualification || null,
        experience: facultyForm.experience
          ? parseInt(facultyForm.experience)
          : null,
      };

      if (editingFaculty) {
        facultyData.id = editingFaculty.id;
      }

      const { error } = await db.from("faculty_council").upsert(facultyData);

      if (error) throw error;

      await fetchFacultyCouncil();
      setIsFacultyModalOpen(false);
    } catch (error: unknown) {
      logger.error(
        "Error saving faculty:",
        error instanceof Error ? error.message : error
      );
      setUpdateError(
        error instanceof Error ? error.message : "Failed to save member"
      );
    } finally {
      setIsUpdating(false);
    }
  };

  // Excel template export / import for both council lists.
  const [councilBusy, setCouncilBusy] = useState<CouncilKind | null>(null);

  const exportCouncil = async (kind: CouncilKind) => {
    try {
      setCouncilBusy(kind);
      await downloadCouncilTemplate(
        kind,
        (kind === "student"
          ? studentCouncil
          : facultyCouncil) as unknown as Record<string, unknown>[]
      );
    } catch (error: unknown) {
      logger.error("Error making council template:", error);
      alert("Could not make the template. Try again.");
    } finally {
      setCouncilBusy(null);
    }
  };

  const importCouncil = async (kind: CouncilKind, file: File | undefined) => {
    if (!file || !sessionUserId) return;
    if (!/\.xlsx$/i.test(file.name)) {
      alert("Upload the .xlsx file (Excel). .xls and .csv are not supported.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("That file is over 5 MB.");
      return;
    }
    setCouncilBusy(kind);
    try {
      const { rows, errors } = await readCouncilFile(kind, file);
      if (rows.length === 0) {
        alert(
          errors.length
            ? `Nothing imported:\n${errors.slice(0, 10).join("\n")}`
            : "The file has no members."
        );
        return;
      }
      // Same email = same member: update it instead of adding a duplicate.
      const existing = kind === "student" ? studentCouncil : facultyCouncil;
      const idByEmail = new Map(
        existing.map((m) => [m.email.trim().toLowerCase(), m.id])
      );
      const records = rows.map((r) => {
        const id = idByEmail.get(String(r.email));
        return {
          ...r,
          ...(kind === "faculty" ? { phone: r.phone ?? "" } : {}),
          club_id: sessionUserId,
          ...(id ? { id } : {}),
        };
      });
      const updates = records.filter((r) => "id" in r).length;
      const adds = records.length - updates;
      const skipped = errors.length
        ? `\n\n${errors.length} row(s) will be skipped:\n${errors.slice(0, 10).join("\n")}`
        : "";
      if (
        !confirm(
          `Import ${records.length} member(s)? ${adds} new, ${updates} updated.${skipped}`
        )
      )
        return;
      const table = kind === "student" ? "student_council" : "faculty_council";
      // Split so rows with and without an id don't get mixed column sets.
      const withId = records.filter((r) => "id" in r);
      const withoutId = records.filter((r) => !("id" in r));
      if (withId.length) {
        const { error } = await db.from(table).upsert(withId);
        if (error) throw error;
      }
      if (withoutId.length) {
        const { error } = await db.from(table).insert(withoutId);
        if (error) throw error;
      }
      await (kind === "student"
        ? fetchStudentCouncil()
        : fetchFacultyCouncil());
    } catch (error: unknown) {
      logger.error("Error importing council:", error);
      alert(
        error instanceof Error
          ? `Import failed: ${error.message}`
          : "Could not read that file. Save it as .xlsx and try again."
      );
    } finally {
      setCouncilBusy(null);
    }
  };

  const councilActions = (kind: CouncilKind, onAdd: () => void) => (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="og-ghost disabled:opacity-50"
        onClick={() => exportCouncil(kind)}
        disabled={councilBusy !== null}
      >
        <Download className="size-4" aria-hidden />
        Export template
      </button>
      <label
        className={`og-ghost focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--og-violet-2)] ${councilBusy !== null ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
      >
        <Upload className="size-4" aria-hidden />
        {councilBusy === kind ? "Working…" : "Import"}
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          disabled={councilBusy !== null}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void importCouncil(kind, f);
          }}
        />
      </label>
      <button type="button" className="og-btn" onClick={onAdd}>
        <Plus className="size-4" aria-hidden />
        Add member
      </button>
    </div>
  );

  const handleDeleteFaculty = async (id: string) => {
    if (!confirm("Are you sure you want to delete this member?")) return;

    try {
      const { error } = await db.from("faculty_council").delete().eq("id", id);

      if (error) throw error;

      await fetchFacultyCouncil();
    } catch (error: unknown) {
      logger.error(
        "Error deleting faculty:",
        error instanceof Error ? error.message : error
      );
      alert("Failed to delete member");
    }
  };

  if (isLoading) {
    return (
      <div
        className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6"
        role="status"
        aria-label="Loading profile"
      >
        <div className="og-skel h-16 rounded-xl" />
        <div className="og-skel h-24 rounded-xl" />
        <div className="og-skel h-64 rounded-xl" />
      </div>
    );
  }

  const clubName = profileData?.name || session?.user?.name || "Club name";

  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar className="size-16 shrink-0">
            <AvatarImage
              src={session?.user?.image ?? ""}
              alt=""
              className="bg-white object-contain"
            />
            <AvatarFallback className="bg-[var(--og-glass-strong)] text-lg font-semibold text-[var(--og-text)]">
              {clubName[0].toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-balance">
              {clubName}
            </h1>
            <p className="mt-1 text-sm break-words text-[var(--og-muted)]">
              {session?.user?.email ?? ""}
            </p>
          </div>
        </div>
        <button type="button" className="og-ghost" onClick={openEditModal}>
          <Pencil className="size-4" aria-hidden />
          Edit profile
        </button>
      </div>

      <Tabs.Root
        defaultValue="overview"
        className="flex min-w-0 flex-col gap-6"
      >
        <Tabs.List className="og-tabs" aria-label="Club profile">
          <Tabs.Trigger value="overview" className="!flex-none">
            Overview
          </Tabs.Trigger>
          <Tabs.Trigger value="student-council" className="!flex-none">
            Student council
          </Tabs.Trigger>
          <Tabs.Trigger value="faculty-council" className="!flex-none">
            Faculty council
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content
          value="overview"
          className="flex flex-col gap-4 outline-none"
        >
          <dl className="grid grid-cols-3 gap-2 sm:gap-4">
            {[
              ["Self-driven events", stats.selfDrivenCount],
              ["IIC events", stats.iicEventsCount],
              ["Event banners", stats.banners.length],
            ].map(([label, value]) => (
              <div key={label} className="og-paper p-3 sm:p-5">
                <dt className="text-xs sm:text-sm text-[var(--og-paper-muted)]">
                  {label}
                </dt>
                <dd className="mt-2 text-2xl font-semibold tabular-nums sm:text-3xl">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
              <section className="og-paper p-5">
                <h2 className="text-base font-semibold">About</h2>
                {profileData?.about ? (
                  <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-line">
                    {profileData.about}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-[var(--og-paper-muted)]">
                    No description yet. Use Edit profile to add one.
                  </p>
                )}
              </section>

              <section className="og-paper p-5">
                <h2 className="text-base font-semibold">Event gallery</h2>
                {stats.banners.length > 0 ? (
                  <Carousel
                    className="mt-3"
                    opts={{ align: "center", loop: true }}
                    plugins={autoplayPlugin}
                  >
                    <CarouselContent>
                      {stats.banners.map((bannerUrl, index) => (
                        <CarouselItem key={index}>
                          <div className="relative aspect-video overflow-hidden rounded-lg bg-[var(--og-paper-2)]">
                            {/* Not next/image: it refuses hosts that are not listed. */}
                            <SafeImg
                              src={bannerUrl}
                              alt={`Event banner ${index + 1}`}
                              className="size-full object-contain"
                              fallback={null}
                            />
                          </div>
                        </CarouselItem>
                      ))}
                    </CarouselContent>
                  </Carousel>
                ) : (
                  <div className="flex flex-col items-center py-10 text-center">
                    <ImageIcon
                      className="mb-3 size-8 text-[var(--og-dim)]"
                      aria-hidden
                    />
                    <p className="text-sm text-[var(--og-paper-muted)]">
                      No event banners yet. They show here once you create
                      self-driven events.
                    </p>
                  </div>
                )}
              </section>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <section className="og-paper p-5">
                <h2 className="text-base font-semibold">Faculty coordinator</h2>
                {profileData?.faculty_coordinator ? (
                  <>
                    <p className="mt-3 text-sm font-medium break-words">
                      {profileData.faculty_coordinator}
                    </p>
                    {profileData.faculty_coordinator_designation && (
                      <p className="mt-1 text-sm text-[var(--og-paper-muted)]">
                        {profileData.faculty_coordinator_designation}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-3 text-sm text-[var(--og-paper-muted)]">
                    No faculty coordinator added yet.
                  </p>
                )}
              </section>
            </div>
          </div>
        </Tabs.Content>

        <Tabs.Content value="student-council" className="min-w-0 outline-none">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Student council members</h2>
            {councilActions("student", () => openStudentModal())}
          </div>
          <div className="relative og-paper overflow-x-auto">
            <table
              className="og-table min-w-[900px] tbl-stack tbl-act"
              style={stackLabels([
                "Role",
                "Name",
                "Email",
                "Discipline",
                "Semester",
                "Stream",
                "Year",
                "Association",
                "",
              ])}
            >
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Discipline</th>
                  <th>Semester</th>
                  <th>Stream</th>
                  <th>Year</th>
                  <th>Association</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {studentCouncil.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-10 text-center text-[var(--og-paper-muted)]"
                    >
                      No student council members added yet.
                    </td>
                  </tr>
                ) : (
                  studentCouncil.map((member) => (
                    <tr key={member.id}>
                      <td>{member.role}</td>
                      <td className="font-medium">{member.name}</td>
                      <td>{member.email}</td>
                      <td>{member.discipline || "—"}</td>
                      <td>{member.semester || "—"}</td>
                      <td>{member.stream || "—"}</td>
                      <td>{member.year || "—"}</td>
                      <td>{member.association_with || "—"}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            className="og-icon-btn"
                            aria-label={`Edit ${member.name}`}
                            onClick={() => openStudentModal(member)}
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="og-icon-btn hover:text-[var(--og-bad-text)]"
                            aria-label={`Delete ${member.name}`}
                            onClick={() => handleDeleteStudent(member.id)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Tabs.Content>

        <Tabs.Content value="faculty-council" className="min-w-0 outline-none">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Faculty council members</h2>
            {councilActions("faculty", () => openFacultyModal())}
          </div>
          <div className="relative og-paper overflow-x-auto">
            <table
              className="og-table min-w-[900px] tbl-stack tbl-act"
              style={stackLabels([
                "Role",
                "Name",
                "Phone",
                "Email",
                "Department",
                "Designation",
                "Qualification",
                "Experience (years)",
                "",
              ])}
            >
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Designation</th>
                  <th>Qualification</th>
                  <th>Experience (years)</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {facultyCouncil.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-10 text-center text-[var(--og-paper-muted)]"
                    >
                      No faculty council members added yet.
                    </td>
                  </tr>
                ) : (
                  facultyCouncil.map((member) => (
                    <tr key={member.id}>
                      <td>{member.role}</td>
                      <td className="font-medium">{member.name}</td>
                      <td>{member.phone}</td>
                      <td>{member.email}</td>
                      <td>{member.department || "—"}</td>
                      <td>{member.designation || "—"}</td>
                      <td>{member.qualification || "—"}</td>
                      <td>{member.experience || "—"}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            className="og-icon-btn"
                            aria-label={`Edit ${member.name}`}
                            onClick={() => openFacultyModal(member)}
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="og-icon-btn hover:text-[var(--og-bad-text)]"
                            aria-label={`Delete ${member.name}`}
                            onClick={() => handleDeleteFaculty(member.id)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Tabs.Content>
      </Tabs.Root>

      {/* Edit Profile Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className={`${DIALOG} sm:max-w-[500px]`}>
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="min-w-0">
              <label htmlFor="name" className="og-label">
                Club Name
              </label>
              <input
                id="name"
                value={editForm.name}
                onChange={(e) =>
                  setEditForm({ ...editForm, name: e.target.value })
                }
                className="og-input"
                placeholder="Enter club name"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="about" className="og-label">
                About
              </label>
              <textarea
                id="about"
                value={editForm.about}
                onChange={(e) =>
                  setEditForm({ ...editForm, about: e.target.value })
                }
                className="og-input"
                placeholder="Tell us about your club..."
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="faculty_coordinator" className="og-label">
                Faculty Coordinator
              </label>
              <input
                id="faculty_coordinator"
                value={editForm.faculty_coordinator}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    faculty_coordinator: e.target.value,
                  })
                }
                className="og-input"
                placeholder="Faculty coordinator name"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="faculty_coordinator_designation"
                className="og-label"
              >
                Faculty Designation
              </label>
              <input
                id="faculty_coordinator_designation"
                value={editForm.faculty_coordinator_designation}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    faculty_coordinator_designation: e.target.value,
                  })
                }
                className="og-input"
                placeholder="Faculty coordinator designation"
              />
            </div>

            {updateError && (
              <p className="text-sm text-[var(--og-bad-text)]">{updateError}</p>
            )}
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="og-ghost"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleUpdateProfile}
              disabled={isUpdating}
              className="og-btn"
            >
              {isUpdating ? "Updating..." : "Save Changes"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Student Council Modal */}
      <Dialog open={isStudentModalOpen} onOpenChange={setIsStudentModalOpen}>
        <DialogContent className={`${DIALOG} sm:max-w-[600px]`}>
          <DialogHeader>
            <DialogTitle>
              {editingStudent ? "Edit Student Member" : "Add Student Member"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="student-role" className="og-label">
                  Role *
                </label>
                <input
                  id="student-role"
                  value={studentForm.role}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, role: e.target.value })
                  }
                  className="og-input"
                  placeholder="e.g., President, Vice President"
                  required
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="student-name" className="og-label">
                  Name *
                </label>
                <input
                  id="student-name"
                  value={studentForm.name}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, name: e.target.value })
                  }
                  className="og-input"
                  placeholder="Full name"
                  required
                />
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="student-email" className="og-label">
                Email *
              </label>
              <input
                id="student-email"
                type="email"
                value={studentForm.email}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, email: e.target.value })
                }
                className="og-input"
                placeholder="email@example.com"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="student-discipline" className="og-label">
                  Discipline
                </label>
                <input
                  id="student-discipline"
                  value={studentForm.discipline}
                  onChange={(e) =>
                    setStudentForm({
                      ...studentForm,
                      discipline: e.target.value,
                    })
                  }
                  className="og-input"
                  placeholder="e.g., Engineering"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="student-semester" className="og-label">
                  Semester
                </label>
                <input
                  id="student-semester"
                  value={studentForm.semester}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, semester: e.target.value })
                  }
                  className="og-input"
                  placeholder="e.g., 5th"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="student-stream" className="og-label">
                  Stream
                </label>
                <input
                  id="student-stream"
                  value={studentForm.stream}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, stream: e.target.value })
                  }
                  className="og-input"
                  placeholder="e.g., Computer Science"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="student-year" className="og-label">
                  Year
                </label>
                <input
                  id="student-year"
                  type="number"
                  value={studentForm.year}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, year: e.target.value })
                  }
                  className="og-input"
                  placeholder="e.g., 2024"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="student-association" className="og-label">
                Association With
              </label>
              <input
                id="student-association"
                value={studentForm.association_with}
                onChange={(e) =>
                  setStudentForm({
                    ...studentForm,
                    association_with: e.target.value,
                  })
                }
                className="og-input"
                placeholder="Additional association information"
              />
            </div>

            {updateError && (
              <p className="text-sm text-[var(--og-bad-text)]">{updateError}</p>
            )}
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setIsStudentModalOpen(false)}
              className="og-ghost"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveStudent}
              disabled={isUpdating}
              className="og-btn"
            >
              {isUpdating ? "Saving..." : "Save"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Faculty Council Modal */}
      <Dialog open={isFacultyModalOpen} onOpenChange={setIsFacultyModalOpen}>
        <DialogContent className={`${DIALOG} sm:max-w-[600px]`}>
          <DialogHeader>
            <DialogTitle>
              {editingFaculty ? "Edit Faculty Member" : "Add Faculty Member"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="faculty-role" className="og-label">
                  Role *
                </label>
                <input
                  id="faculty-role"
                  value={facultyForm.role}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, role: e.target.value })
                  }
                  className="og-input"
                  placeholder="e.g., Chairperson, Member"
                  required
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="faculty-name" className="og-label">
                  Name *
                </label>
                <input
                  id="faculty-name"
                  value={facultyForm.name}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, name: e.target.value })
                  }
                  className="og-input"
                  placeholder="Full name"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="faculty-phone" className="og-label">
                  Phone *
                </label>
                <input
                  id="faculty-phone"
                  value={facultyForm.phone}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, phone: e.target.value })
                  }
                  className="og-input"
                  placeholder="Contact number"
                  required
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="faculty-email" className="og-label">
                  Email *
                </label>
                <input
                  id="faculty-email"
                  type="email"
                  value={facultyForm.email}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, email: e.target.value })
                  }
                  className="og-input"
                  placeholder="email@example.com"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="faculty-department" className="og-label">
                  Department
                </label>
                <input
                  id="faculty-department"
                  value={facultyForm.department}
                  onChange={(e) =>
                    setFacultyForm({
                      ...facultyForm,
                      department: e.target.value,
                    })
                  }
                  className="og-input"
                  placeholder="e.g., Computer Science"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="faculty-designation" className="og-label">
                  Designation
                </label>
                <input
                  id="faculty-designation"
                  value={facultyForm.designation}
                  onChange={(e) =>
                    setFacultyForm({
                      ...facultyForm,
                      designation: e.target.value,
                    })
                  }
                  className="og-input"
                  placeholder="e.g., Professor, Associate Professor"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="faculty-qualification" className="og-label">
                  Qualification
                </label>
                <input
                  id="faculty-qualification"
                  value={facultyForm.qualification}
                  onChange={(e) =>
                    setFacultyForm({
                      ...facultyForm,
                      qualification: e.target.value,
                    })
                  }
                  className="og-input"
                  placeholder="e.g., Ph.D., M.Tech"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="faculty-experience" className="og-label">
                  Experience (years)
                </label>
                <input
                  id="faculty-experience"
                  type="number"
                  value={facultyForm.experience}
                  onChange={(e) =>
                    setFacultyForm({
                      ...facultyForm,
                      experience: e.target.value,
                    })
                  }
                  className="og-input"
                  placeholder="Years of experience"
                />
              </div>
            </div>

            {updateError && (
              <p className="text-sm text-[var(--og-bad-text)]">{updateError}</p>
            )}
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setIsFacultyModalOpen(false)}
              className="og-ghost"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveFaculty}
              disabled={isUpdating}
              className="og-btn"
            >
              {isUpdating ? "Saving..." : "Save"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
