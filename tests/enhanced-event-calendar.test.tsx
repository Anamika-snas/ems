import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EnhancedEventCalendar } from "@/components/enhanced-event-calendar";

vi.mock("@/lib/supabase/browserClient", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ order: async () => ({ data: [], error: null }) }),
      }),
    }),
  },
}));

// Use a native control for the quarter so these tests exercise request ordering
// without relying on pointer capture or positioning in jsdom.
vi.mock("@/components/ui/select", () => ({
  Select: ({
    value,
    onValueChange,
  }: {
    value: string;
    onValueChange: (value: string) => void;
  }) =>
    value.startsWith("semester-") ? (
      <select
        aria-label="Quarter"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
      >
        <option value="semester-1-quarter-1">Q1</option>
        <option value="semester-1-quarter-2">Q2</option>
      </select>
    ) : null,
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: () => null,
  SelectItem: () => null,
}));

afterEach(() => vi.unstubAllGlobals());

function events(...names: string[]) {
  return Response.json({
    data: names.map((name) => ({
      id: name,
      name,
      start_datetime: new Date().toISOString(),
    })),
  });
}

it("keeps the new quarter when an older request finishes last", async () => {
  let finishFirst!: (res: Response) => void;
  const first = new Promise<Response>((resolve) => {
    finishFirst = resolve;
  });
  const request = vi
    .fn()
    .mockReturnValueOnce(first)
    .mockResolvedValueOnce(events("Current"));
  vi.stubGlobal("fetch", request);
  render(<EnhancedEventCalendar />);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  fireEvent.change(screen.getByLabelText("Quarter"), {
    target: { value: "semester-1-quarter-2" },
  });
  expect(await screen.findByText("Current")).toBeInTheDocument();
  expect(JSON.parse(request.mock.calls[1][1].body).filters).toContainEqual({
    column: "quarter",
    op: "eq",
    value: "quarter-2",
  });
  await act(async () => {
    finishFirst(events("Previous"));
  });
  expect(screen.getByText("Current")).toBeInTheDocument();
  expect(screen.queryByText("Previous")).not.toBeInTheDocument();
});

it("applies search to the day details and the calendar markers", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(events("Workshop", "Seminar"))
  );
  render(<EnhancedEventCalendar />);
  expect(await screen.findByText("Seminar")).toBeInTheDocument();
  expect(screen.getByTitle("Seminar")).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText("Search events..."), {
    target: { value: "WORK" },
  });
  expect(screen.queryByTitle("Seminar")).not.toBeInTheDocument();
  expect(screen.queryByText("Seminar")).not.toBeInTheDocument();
  expect(screen.getByTitle("Workshop")).toBeInTheDocument();
  expect(screen.getByText("Workshop")).toBeInTheDocument();
});
