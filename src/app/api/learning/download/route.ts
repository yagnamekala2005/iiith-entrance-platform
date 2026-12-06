import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeFilename(value: string): string {
  const filename = value
    .replace(/[\\/:*?"<>|\r\n]+/g, "-")
    .replace(/[. ]+$/g, "")
    .trim();
  return filename.toLowerCase().endsWith(".pdf") ? filename : `${filename || "learning-document"}.pdf`;
}

export async function GET(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const requestedUrl = new URL(request.url).searchParams.get("url");
  const requestedFilename = new URL(request.url).searchParams.get("filename");

  if (!supabaseUrl || !requestedUrl) {
    return NextResponse.json({ error: "A valid PDF URL is required." }, { status: 400 });
  }

  let supabaseOrigin: string;
  let fileUrl: URL;
  try {
    supabaseOrigin = new URL(supabaseUrl).origin;
    fileUrl = new URL(requestedUrl);
  } catch {
    return NextResponse.json({ error: "A valid PDF URL is required." }, { status: 400 });
  }

  if (
    fileUrl.origin !== supabaseOrigin ||
    !fileUrl.pathname.startsWith("/storage/v1/object/public/learning-materials/")
  ) {
    return NextResponse.json({ error: "This PDF source is not allowed." }, { status: 400 });
  }

  const filename = safeFilename(requestedFilename || "learning-document");
  fileUrl.searchParams.set("download", filename);

  try {
    const upstream = await fetch(fileUrl, {
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "Unable to download this PDF." }, { status: upstream.status || 502 });
    }

    const headers = new Headers({
      "Content-Type": upstream.headers.get("content-type") || "application/pdf",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\x20-\x7E]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    });
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);

    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Unable to download this PDF." }, { status: 502 });
  }
}