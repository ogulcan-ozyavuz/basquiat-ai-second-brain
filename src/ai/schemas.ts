import { z } from 'zod';
import type Anthropic from '@anthropic-ai/sdk';
const confidence = z.number().min(0).max(1);
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, 'Invalid date');
export const classifySchema = z.object({
  title: z.string().max(80),
  language: z.string().min(2),
  category: z.object({
    existing_id: z.string().nullable(),
    new_name: z.string().max(32).optional(),
    fallback_id: z.string().optional(),
    confidence,
  }),
  project: z
    .object({
      existing_id: z.string().nullable().optional(),
      new_name: z.string().max(48).optional(),
      new_description: z.string().max(200).optional(),
      confidence,
    })
    .nullable(),
  people: z.array(z.object({ existing_id: z.string().nullable().optional(), name: z.string().min(1) })).max(12),
  topics: z.array(z.string()).max(5),
  summary: z.string().max(400),
  key_points: z.array(z.string()).max(6),
  insight: z.string().max(400).nullable().optional(),
  action_items: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        assignee_name: z.string().nullable().optional(),
        due_date: date.nullable().optional(),
      }),
    )
    .max(8),
});
export const linkSchema = z.object({
  related: z.array(z.object({ note_id: z.string(), strength: confidence, reason: z.string().max(90) })).max(5),
});
export function tool(name: string, schema: z.ZodType, description: string): Anthropic.Tool {
  return { name, description, input_schema: z.toJSONSchema(schema) as Anthropic.Tool.InputSchema };
}
