import { z } from "zod";
import { clamp } from "../../shared/math.ts";

export const lanternInputSchema = z.object({
  mx: z
    .number()
    .finite()
    .transform((n) => clamp(n, -1, 1)),
  my: z
    .number()
    .finite()
    .transform((n) => clamp(n, -1, 1)),
  pulse: z.boolean().optional(),
});

export const lanternActionSchema = z.object({
  type: z.literal("pulse"),
});
