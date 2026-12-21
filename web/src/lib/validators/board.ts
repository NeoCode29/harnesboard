import { z } from "zod";

export const createBoardSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Nama board minimal 2 karakter")
    .max(100, "Nama board maksimal 100 karakter"),
  description: z
    .string()
    .trim()
    .max(500, "Deskripsi maksimal 500 karakter")
    .optional(),
});

export const updateBoardSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isFavorite: z.boolean().optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format email tidak valid"),
});

export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
