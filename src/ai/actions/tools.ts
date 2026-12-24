import { z } from 'zod';
import { date } from '../schemas';
const text = z.string().trim().min(1);
export const actionSchemas = {
  search_notes: z
    .object({
      query: text,
      project: text.optional(),
      person: text.optional(),
      from: date.optional(),
      to: date.optional(),
      limit: z.number().int().min(1).max(10).optional(),
    })
    .strict(),
  get_notes: z.object({ ids: z.array(text).max(5) }).strict(),
  append_to_note: z.object({ markdown: text }).strict(),
  replace_note: z
    .object({ title: text.max(80).optional(), body_md: z.string().optional() })
    .strict()
    .refine((v) => v.title !== undefined || v.body_md !== undefined, 'Supply title or body'),
  set_filing: z
    .object({ category: text.optional(), project: text.nullable().optional() })
    .strict()
    .refine((v) => v.category !== undefined || v.project !== undefined, 'Supply filing'),
  create_task: z
    .object({
      title: text.max(120),
      assignee_handle: text.optional(),
      due_date: date.optional(),
      priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
      body_md: z.string().optional(),
    })
    .strict(),
  create_note: z
    .object({ title: text.max(80), body_md: z.string(), category: text.optional(), project: text.optional() })
    .strict(),
  link_notes: z.object({ target_note_id: text, reason: text.max(90) }).strict(),
};
export type ActionTool = keyof typeof actionSchemas;
