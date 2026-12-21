"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalErrorBoundary({
  error,
  reset,
}: GlobalErrorProps) {
  const router = useRouter();

  useEffect(() => {
    console.error("[GLOBAL_ERROR_BOUNDARY]", error);
  }, [error]);

  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#fafafa",
          color: "#09090b",
          fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
          padding: "24px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "440px",
            border: "1px solid #e4e4e7",
            borderRadius: "8px",
            backgroundColor: "#ffffff",
            padding: "32px",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              fontFamily: "ui-monospace, monospace",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: "#c2410c",
            }}
          >
            Critical Error
          </p>
          <h1
            style={{
              margin: "8px 0 0",
              fontSize: "22px",
              fontWeight: 600,
              letterSpacing: "-0.02em",
            }}
          >
            Aplikasi Mengalami Gangguan
          </h1>
          <p
            style={{
              margin: "8px 0 0",
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#52525b",
            }}
          >
            Terjadi kesalahan tak terduga pada sistem. Silakan muat ulang halaman untuk melanjutkan.
          </p>
          {error.digest ? (
            <p
              style={{
                margin: "12px 0 0",
                padding: "6px 10px",
                border: "1px solid #e4e4e7",
                borderRadius: "4px",
                backgroundColor: "#f4f4f5",
                fontFamily: "ui-monospace, monospace",
                fontSize: "12px",
                color: "#71717a",
              }}
            >
              Ref: {error.digest}
            </p>
          ) : null}
          <div
            style={{
              marginTop: "24px",
              paddingTop: "20px",
              borderTop: "1px solid #e4e4e7",
              display: "flex",
              gap: "12px",
            }}
          >
            <button
              type="button"
              onClick={reset}
              style={{
                cursor: "pointer",
                border: "none",
                borderRadius: "6px",
                backgroundColor: "#c2410c",
                color: "#ffffff",
                padding: "8px 16px",
                fontSize: "14px",
                fontWeight: 500,
              }}
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => router.push("/")}
              style={{
                cursor: "pointer",
                border: "1px solid #e4e4e7",
                borderRadius: "6px",
                backgroundColor: "#ffffff",
                color: "#09090b",
                padding: "8px 16px",
                fontSize: "14px",
                fontWeight: 500,
              }}
            >
              Ke Dashboard
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
