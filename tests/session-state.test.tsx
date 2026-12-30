/** What a page loaded stays until sign-out or a hard refresh. */

import { act, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, expect, it } from "vitest";
import {
  clearSessionState,
  useSessionLoading,
  useSessionState,
} from "@/lib/session-state";

let finish: (v: string) => void;
function Page() {
  const [name, setName] = useSessionState("page:name", "");
  const [loading, setLoading] = useSessionLoading("page:loading");
  useEffect(() => {
    let on = true;
    setLoading(true);
    new Promise<string>((ok) => (finish = ok)).then((v) => {
      if (!on) return;
      setName(v);
      setLoading(false);
    });
    return () => {
      on = false;
    };
  }, [setLoading, setName]);
  return <p>{loading ? "Loading…" : name}</p>;
}
const load = (v: string) => act(async () => finish(v));

beforeEach(() => act(() => clearSessionState()));

it("shows the page at once when you come back, then refreshes quietly", async () => {
  const first = render(<Page />);
  expect(screen.getByText("Loading…")).toBeInTheDocument();
  await load("Hackathon");
  first.unmount();

  render(<Page />);
  expect(screen.getByText("Hackathon")).toBeInTheDocument();
  await load("Hackathon 2");
  expect(screen.getByText("Hackathon 2")).toBeInTheDocument();
});

it("forgets everything when cleared (sign-out)", async () => {
  const first = render(<Page />);
  await load("Private");
  first.unmount();
  act(() => clearSessionState());
  render(<Page />);
  expect(screen.queryByText("Private")).toBeNull();
  expect(screen.getByText("Loading…")).toBeInTheDocument();
});
