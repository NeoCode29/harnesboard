import { z } from "zod";
import { FIXED_COLUMN_TITLES } from "@/types/domain";

export const prioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);

export const createCardSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Judul kartu minimal 2 karakter")
    .max(200, "Judul kartu maksimal 200 karakter"),
  description: z.string().max(10000).optional(),
  columnTitle: z.enum(FIXED_COLUMN_TITLES).optional(),
  columnId: z.string().min(1).optional(),
  priority: prioritySchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
});

export const updateCardSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().max(10000).optional(),
  priority: prioritySchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
});

export const moveCardSchema = z.object({
  targetColumn: z.enum(FIXED_COLUMN_TITLES),
  order: z.number().int().min(0).optional(),
});

export const reportClaimItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  rule: z.string().trim().min(3).max(500),
  file: z.string().trim().min(1).max(300),
  lines: z.string().trim().min(1).max(50),
});

export const submitContextReportSchema = z.object({
  items: z
    .array(reportClaimItemSchema)
    .min(1, "Minimal 1 poin bukti aturan wajib dilampirkan"),
});

export const verifyReportItemSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["VERIFIED", "REJECTED"]),
  note: z.string().trim().max(1000).optional(),
});

export const verifyContextReportSchema = z.object({
  items: z.array(verifyReportItemSchema).min(1),
  comment: z.string().trim().max(2000).optional(),
});

export const addCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Komentar tidak boleh kosong")
    .max(5000, "Komentar maksimal 5000 karakter"),
  isAiGenerated: z.boolean().optional(),
});

export type CreateCardInput = z.infer<typeof createCardSchema>;
export type UpdateCardInput = z.infer<typeof updateCardSchema>;
export type MoveCardInput = z.infer<typeof moveCardSchema>;
export type SubmitContextReportInput = z.infer<typeof submitContextReportSchema>;
export type VerifyContextReportInput = z.infer<typeof verifyContextReportSchema>;
export type AddCommentInput = z.infer<typeof addCommentSchema>;
