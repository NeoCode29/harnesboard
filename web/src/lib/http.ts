import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "REVIEW_GATE_BLOCKED"
  | "AI_CANNOT_MARK_DONE"
  | "OPEN_UI_PINS_REMAINING"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ErrorDetail {
  path?: string;
  message: string;
}

export class AppError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly details: ErrorDetail[];

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    details: ErrorDetail[] = []
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function ok<T>(data: T, status = 200): NextResponse<{ data: T }> {
  return NextResponse.json({ data }, { status });
}

export function fail(
  message: string,
  code: ErrorCode,
  status: number,
  details: ErrorDetail[] = [],
  headers?: HeadersInit
): NextResponse<{ error: string; code: ErrorCode; details: ErrorDetail[] }> {
  return NextResponse.json(
    {
      error: message,
      code,
      details,
    },
    { status, ...(headers ? { headers } : {}) }
  );
}

export function handleRouteError(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return fail(err.message, err.code, err.status, err.details);
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return fail("Payload tidak valid", "VALIDATION_ERROR", 400, details);
  }

  if (err instanceof SyntaxError) {
    return fail("Payload JSON tidak valid.", "BAD_REQUEST", 400);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return fail(
        "Data sudah terdaftar (konflik keunikan).",
        "CONFLICT",
        409
      );
    }
    if (err.code === "P2003") {
      return fail(
        "Referensi relasi data tidak valid.",
        "BAD_REQUEST",
        400
      );
    }
    if (err.code === "P2025") {
      return fail(
        "Data yang diminta tidak ditemukan.",
        "NOT_FOUND",
        404
      );
    }
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    return fail("Parameter query tidak valid.", "VALIDATION_ERROR", 400);
  }

  console.error("[API_ERROR]", err);
  return fail("Terjadi kesalahan internal server", "INTERNAL_ERROR", 500);
}
