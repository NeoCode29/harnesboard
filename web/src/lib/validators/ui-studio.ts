import { z } from "zod";

export const UI_PAGE_PATH_REGEX = /^[a-zA-Z0-9/_#-]+$/;

export const uiPagePathSchema = z
  .string()
  .trim()
  .min(1, "Path wajib diisi")
  .max(160, "Path maksimal 160 karakter")
  .refine(
    (p) => UI_PAGE_PATH_REGEX.test(p) && !p.includes(".."),
    "Path hanya boleh berisi huruf, angka, '/', '_', '-', '#' tanpa '..'"
  );

export const upsertUiPageSchema = z.object({
  kind: z.enum(["PAGE", "TEMPLATE"]).default("PAGE"),
  title: z.string().trim().min(2).max(160),
  path: uiPagePathSchema,
  description: z.string().trim().max(1000).nullable().optional(),
  htmlContent: z.string().min(1, "Konten HTML wajib diisi").max(500_000),
  cssContent: z.string().max(200_000).optional(),
  status: z.enum(["DRAFT", "APPROVED"]).optional(),
  order: z.number().int().min(0).optional(),
});

export const updateUiPageSchema = z
  .object({
    kind: z.enum(["PAGE", "TEMPLATE"]).optional(),
    title: z.string().trim().min(2).max(160).optional(),
    path: uiPagePathSchema.optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    htmlContent: z.string().min(1, "Konten HTML wajib diisi").max(500_000).optional(),
    cssContent: z.string().max(200_000).optional(),
    status: z.enum(["DRAFT", "APPROVED"]).optional(),
    order: z.number().int().min(0).optional(),
  })
  .refine(
    (data) =>
      data.kind !== undefined ||
      data.title !== undefined ||
      data.path !== undefined ||
      data.description !== undefined ||
      data.htmlContent !== undefined ||
      data.cssContent !== undefined ||
      data.status !== undefined ||
      data.order !== undefined,
    {
      message: "Minimal satu field halaman UI Studio harus diisi untuk pembaruan.",
    }
  );

export const createAnnotationSchema = z.object({
  posX: z.number().min(0).max(100),
  posY: z.number().min(0).max(100),
  width: z.number().min(1).max(100).default(18),
  height: z.number().min(1).max(100).default(12),
  comment: z
    .string()
    .trim()
    .min(2, "Catatan revisi minimal 2 karakter")
    .max(2000, "Catatan revisi maksimal 2000 karakter"),
  cardId: z.string().min(1).optional(),
});

export const updateAnnotationSchema = z
  .object({
    status: z.enum(["OPEN", "RESOLVED"]).optional(),
    comment: z
      .string()
      .trim()
      .min(2, "Catatan revisi minimal 2 karakter")
      .max(2000, "Catatan revisi maksimal 2000 karakter")
      .optional(),
    posX: z.number().min(0).max(100).optional(),
    posY: z.number().min(0).max(100).optional(),
    width: z.number().min(1).max(100).optional(),
    height: z.number().min(1).max(100).optional(),
    resolutionNote: z.string().trim().max(2000).optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.comment !== undefined ||
      data.posX !== undefined ||
      data.posY !== undefined ||
      data.width !== undefined ||
      data.height !== undefined,
    {
      message:
        "Minimal satu field (status, komentar, atau koordinat area blok) harus diisi.",
    }
  );

export type UpsertUiPageInput = z.infer<typeof upsertUiPageSchema>;
export type UpdateUiPageInput = z.infer<typeof updateUiPageSchema>;
export type CreateAnnotationInput = z.input<typeof createAnnotationSchema>;
export type UpdateAnnotationInput = z.infer<typeof updateAnnotationSchema>;
