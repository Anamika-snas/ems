import { Award, ChevronRight, Clock, MapPin, Megaphone } from "lucide-react";
import type { ReactNode } from "react";
import { Frame, TopBar } from "./parts";

const STATS = [
  ["Registered", "5"],
  ["Attended", "3"],
  ["Certificates", "2"],
  ["Clubs", "4"],
] as const;

function Block({
  title,
  link,
  children,
}: {
  title: string;
  link?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-[18px] px-[16px]">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {link && (
          <span className="text-[11px] font-medium text-[#8b7cf6]">{link}</span>
        )}
      </div>
      <div className="mt-[8px] flex flex-col gap-[8px]">{children}</div>
    </section>
  );
}

function Row({
  title,
  meta,
  pill,
  ok,
}: {
  title: string;
  meta: string;
  pill: string;
  ok?: boolean;
}) {
  return (
    <div className="flex items-center gap-[10px] rounded-xl border border-white/[0.08] bg-[#131319] p-[10px]">
      <span className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-lg bg-[linear-gradient(135deg,#2b2266,#4b3fa8)] text-[15px] font-bold">
        {title.charAt(0)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-semibold">{title}</p>
        <p className="mt-[2px] flex items-center gap-[4px] truncate text-[10.5px] text-[#85858f]">
          <Clock className="h-[10px] w-[10px]" />
          {meta}
        </p>
      </div>
      <span
        className={`rounded-full px-[8px] py-[2px] text-[10px] font-semibold ${ok ? "bg-[#22c55e]/15 text-[#4ade80]" : "bg-white/10 text-[#c9c9d2]"}`}
      >
        {pill}
      </span>
    </div>
  );
}

/** The student's home: summary counts, today, next events, notices. */
export function DashboardScreen() {
  return (
    <Frame>
      <TopBar />
      <div className="px-[16px] pt-[4px]">
        <p className="text-[11px] text-[#85858f]">Your home</p>
        <h2 className="text-[22px] font-bold leading-tight">Welcome back</h2>
      </div>

      <dl className="mx-[16px] mt-[12px] grid grid-cols-4 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08]">
        {STATS.map(([k, v]) => (
          <div key={k} className="bg-[#131319] px-[8px] py-[9px]">
            <dt className="text-[9.5px] text-[#85858f]">{k}</dt>
            <dd className="mt-[2px] text-[18px] font-semibold tabular-nums">
              {v}
            </dd>
          </div>
        ))}
      </dl>

      <Block title="Today">
        <div className="overflow-hidden rounded-2xl border border-[#8b7cf6]/30 bg-[linear-gradient(135deg,#241a48,#121218)] p-[12px]">
          <span className="inline-flex items-center gap-[5px] rounded-full bg-[#22c55e]/15 px-[8px] py-[2px] text-[10px] font-semibold text-[#22c55e]">
            <span className="h-[5px] w-[5px] rounded-full bg-[#22c55e]" />
            Starts 10:00 am
          </span>
          <p className="mt-[6px] text-[16px] font-bold">Metaloop</p>
          <p className="mt-[2px] flex items-center gap-[4px] text-[11px] text-[#a1a1ad]">
            <MapPin className="h-[11px] w-[11px]" /> Auditorium, MLRIT · CODE
          </p>
          <span className="mt-[10px] inline-flex h-[30px] items-center rounded-full bg-[#8b7cf6] px-[14px] text-[11px] font-semibold text-[#12062b]">
            Show entry pass
          </span>
        </div>
      </Block>

      <Block title="Your next events" link="See all">
        <Row title="Metaloop" meta="18 Dec · Auditorium" pill="Registered" ok />
        <Row
          title="Equinox 2.0"
          meta="9 Jan · Venue TBA"
          pill="Registered"
          ok
        />
      </Block>

      <Block title="Registration closing">
        <Row title="Hustle Mania 2" meta="Closes 16 Dec" pill="Open" />
      </Block>

      <Block title="Announcements" link="See all">
        {[
          "Metaloop: bring your college ID",
          "Equinox auditions this Friday",
        ].map((t) => (
          <div
            key={t}
            className="flex items-center gap-[10px] rounded-xl border border-white/[0.08] bg-[#131319] p-[10px]"
          >
            <Megaphone className="h-[14px] w-[14px] text-[#8b7cf6]" />
            <p className="flex-1 truncate text-[12px] font-medium">{t}</p>
            <ChevronRight className="h-[13px] w-[13px] text-[#85858f]" />
          </div>
        ))}
      </Block>

      <Block title="Certificates" link="See all">
        <div className="flex items-center gap-[10px] rounded-xl border border-white/[0.08] bg-[#131319] p-[10px]">
          <Award className="h-[16px] w-[16px] text-[#8b7cf6]" />
          <p className="flex-1 text-[12px] font-medium">
            Participation · Hack-a-thon
          </p>
          <span className="text-[10px] text-[#85858f]">Verified</span>
        </div>
      </Block>
    </Frame>
  );
}
