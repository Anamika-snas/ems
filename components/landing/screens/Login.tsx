import { StarMark } from "../HeroStar";
import { StatusBar } from "./parts";

// Static, decorative miniature replica of the EMS /login page for the
// landing-page iPhone mockup. Server component — no interactivity.
export function LoginScreen() {
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#ececf1]"
    >
      <StatusBar />

      {/* Brand, top-left like the real page */}
      <div className="flex shrink-0 items-center px-[24px] pt-[16px]">
        <StarMark className="size-[20px]" gradientId="lp-mark-login" />
        <span className="ml-[8px] text-[14px] font-bold leading-none tracking-[-0.01em]">
          EMS<span className="text-[#7d7d8a]">.MLRIT</span>
        </span>
      </div>

      {/* Centered auth form */}
      <div className="relative flex min-h-0 flex-1 flex-col justify-center px-[24px] pb-[64px]">
        <div className="relative">
          <h1 className="text-[27px] font-semibold leading-[1.2] tracking-[-0.025em]">
            Sign in to EMS
          </h1>
          <p className="mt-[8px] text-[13px] leading-[1.5] text-[#a1a1ad]">
            Events, passes and certificates for MLRIT.
          </p>

          <div className="mt-[28px]">
            <div className="text-[12px] text-[#a1a1ad]">Email</div>
            <div className="mt-[6px] flex h-[44px] items-center rounded-[8px] border border-white/[0.14] bg-[#0e0e13] px-[14px] text-[14px] text-[#ececf1]">
              student@mlrit.ac.in
            </div>
          </div>

          <div className="mt-[16px]">
            <div className="text-[12px] text-[#a1a1ad]">Password</div>
            <div className="mt-[6px] flex h-[44px] items-center justify-between rounded-[8px] border border-white/[0.14] bg-[#0e0e13] px-[14px]">
              <span className="text-[15px] leading-none tracking-[3px] text-[#ececf1]">
                ••••••••••
              </span>
              <span className="relative h-[12px] w-[17px] shrink-0">
                <span className="absolute inset-0 rounded-[50%] border border-[#85858f]" />
                <span className="absolute left-1/2 top-1/2 h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#85858f]" />
              </span>
            </div>
          </div>

          <div className="mt-[20px] flex h-[44px] items-center justify-center rounded-[8px] bg-[#8b7cf6] text-[14px] font-semibold text-[#12062b]">
            Login
          </div>

          <div className="mt-[18px] text-[12px] text-[#a1a1ad] underline underline-offset-[3px]">
            Forgot password?
          </div>
          <div className="mt-[12px] text-[12px] text-[#a1a1ad]">
            New student?{" "}
            <span className="text-[#ececf1] underline underline-offset-[3px]">
              Create an account
            </span>
          </div>

          <div className="mt-[26px] border-t border-white/[0.08] pt-[14px] text-[11px] leading-[1.5] text-[#7d7d8a]">
            Club and admin accounts are set up by the EMS admin.
          </div>
        </div>
      </div>
    </div>
  );
}
