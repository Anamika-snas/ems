import { CheckCircle2, Clock, Megaphone, Sparkles } from "lucide-react";
import { StatusBar } from "./parts";

const announcements = [
  {
    title: "HackFest 2025 registrations open",
    meta: "Tech Innovators Club \u00b7 HackFest 2025 \u00b7 12 Dec 2026, 4:10 pm",
    body: "Registrations are now open for HackFest 2025. Limited seats. Register before 20 Dec to confirm your spot.",
  },
  {
    title: "Venue update for AI Workshop Series",
    meta: "College \u00b7 AI Workshop Series \u00b7 10 Dec 2026, 11:00 am",
    body: "All sessions now run in Seminar Hall B. Carry your student ID for entry.",
  },
];

const notifications = [
  {
    icon: <Clock className="h-[17px] w-[17px] text-[#7dd3fc]" />,
    badge: "bg-[rgba(125,211,252,0.14)]",
    title: "Registration received",
    time: "1 hour ago",
    body: "Your registration for IIC Speaker Series: Startup Ecosystem is waiting for approval.",
  },
  {
    icon: <Clock className="h-[17px] w-[17px] text-[#8b7cf6]" />,
    badge: "bg-[rgba(139,124,246,0.14)]",
    title: "Event reminder",
    time: "Upcoming",
    body: "AI Workshop Series starts in 3 days at 10:00 AM.",
  },
  {
    icon: <CheckCircle2 className="h-[17px] w-[17px] text-[#6ee7b7]" />,
    badge: "bg-[rgba(110,231,183,0.14)]",
    title: "Registration confirmed",
    time: "2 days ago",
    body: "You\u2019re registered for HackFest 2025.",
  },
  {
    icon: <Clock className="h-[17px] w-[17px] text-[#fcd34d]" />,
    badge: "bg-[rgba(252,211,77,0.14)]",
    title: "You\u2019re on the waitlist",
    time: "3 days ago",
    body: "You\u2019re on the waitlist for Web Development Bootcamp. We\u2019ll notify you if a seat opens up.",
  },
  {
    icon: <Sparkles className="h-[17px] w-[17px] text-zinc-300" />,
    badge: "bg-white/[0.06]",
    title: "New event added",
    time: "5 days ago",
    body: "Web Development Bootcamp was added by Tech Innovators Club.",
  },
];

export function AnnouncementsScreen() {
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#ececf1]"
    >
      <StatusBar />

      {/* Header */}
      <div className="px-[16px] pt-[10px]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8b7cf6]">
          Updates
        </p>
        <h1 className="mt-[4px] text-[22px] font-semibold tracking-tight">
          Notifications
        </h1>
        <p className="mt-[4px] text-[11px] leading-[15px] text-[#a1a1ad]">
          Your registration updates, upcoming reminders and newly added events.
        </p>
      </div>

      {/* Notices */}
      <div className="px-[16px] pt-[18px]">
        <p className="text-[11px] font-semibold">Notices</p>
        <div className="mt-[8px] flex flex-col gap-[10px]">
          {announcements.map((a) => (
            <div
              key={a.title}
              className="rounded-[12px] border border-white/[0.08] bg-[#131319] p-[14px]"
            >
              <div className="flex items-start gap-[12px]">
                <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[rgba(139,124,246,0.15)]">
                  <Megaphone className="h-[16px] w-[16px] text-[#8b7cf6]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold leading-[16px]">
                    {a.title}
                  </p>
                  <p className="mt-[3px] truncate text-[10px] text-[#85858f]">
                    {a.meta}
                  </p>
                  <p className="mt-[6px] text-[11px] leading-[15px] text-[#a1a1ad]">
                    {a.body}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Notification feed */}
      <div className="flex flex-col gap-[10px] px-[16px] pt-[18px] pb-[16px]">
        {notifications.map((n) => (
          <div
            key={n.title}
            className="flex items-start gap-[12px] rounded-[12px] border border-white/[0.08] bg-[#131319] p-[14px]"
          >
            <div
              className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full ${n.badge}`}
            >
              {n.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-[8px]">
                <p className="truncate text-[12px] font-semibold">{n.title}</p>
                <span className="shrink-0 text-[10px] text-[#85858f]">
                  {n.time}
                </span>
              </div>
              <p className="mt-[3px] text-[11px] leading-[15px] text-[#a1a1ad]">
                {n.body}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
