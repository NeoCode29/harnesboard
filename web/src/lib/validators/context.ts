import { z } from "zod";

export const CONTEXT_FILENAME_REGEX = /^[A-Za-z0-9._-]+\.(md|json)$/;

export const contextFileNameSchema = z
  .string()
  .trim()
  .refine(
    (name) =>
      CONTEXT_FILENAME_REGEX.test(name) &&
      !name.includes("..") &&
      !name.includes("/") &&
      !name.includes("\\"),
    "Nama file konteks harus datar (pola ^[A-Za-z0-9._-]+\\.(md|json)$, tanpa path traversal)."
  );

export const contextScopeSchema = z.enum(["CORE", "FEATURE"]);

export const upsertContextDocSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Judul dokumen wajib diisi")
    .max(200, "Judul dokumen maksimal 200 karakter"),
  scope: contextScopeSchema.optional(),
  content: z.string().max(500_000, "Konten dokumen terlalu besar"),
  order: z.number().int().min(0).optional(),
});

export type UpsertContextDocInput = z.infer<typeof upsertContextDocSchema>;
