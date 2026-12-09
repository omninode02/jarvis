import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const CreateInput = z.object({
  summary: z.string().min(1).max(300),
  startIso: z.string().min(1),
  durationMinutes: z.number().int().min(5).max(1440).default(60),
  timeZone: z.string().min(1).default("Asia/Kolkata"),
  description: z.string().max(2000).optional(),
});

export const createCalendarTask = createServerFn({ method: "POST" })
  .validator((input: unknown) => CreateInput.parse(input))
  .handler(async ({ data }) => {
    const { createEvent } = await import("./calendar.server");
    const start = new Date(data.startIso);
    if (Number.isNaN(start.getTime())) throw new Error("Invalid start time.");
    const end = new Date(start.getTime() + data.durationMinutes * 60000);
    return createEvent({
      summary: data.summary,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      timeZone: data.timeZone,
      description: data.description,
    });
  });

export const listCalendarTasks = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ max: z.number().int().min(1).max(20).default(5) }).parse(input))
  .handler(async ({ data }) => {
    const { listUpcoming } = await import("./calendar.server");
    return listUpcoming(data.max);
  });
