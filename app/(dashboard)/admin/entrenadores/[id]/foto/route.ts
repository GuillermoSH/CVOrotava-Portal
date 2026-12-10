import { NextResponse } from "next/server";
import sharp from "sharp";

import { getCoach } from "@/lib/coaches/repository";
import { requireRosterWriteAccess } from "@/lib/roster/auth";
import {
  PLAYER_PHOTO_THUMB_SIDE,
  PLAYER_PHOTOS_BUCKET,
  playerPhotoDownloadFilename,
} from "@/lib/roster/player-photo";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const notFoundResponse = () => new NextResponse("Foto no encontrada", { status: 404 });

/** `?thumb=1` miniatura del listado, `?inline=1` vista previa; sin parámetros, descarga en PNG. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await requireRosterWriteAccess();

  const { id } = await context.params;
  const coach = await getCoach(id);
  if (!coach?.photo_path) return notFoundResponse();

  const { data, error } = await createServiceRoleClient()
    .storage.from(PLAYER_PHOTOS_BUCKET)
    .download(coach.photo_path);
  if (error || !data) return notFoundResponse();

  const source = Buffer.from(await data.arrayBuffer());
  const searchParams = new URL(request.url).searchParams;
  const thumb = searchParams.get("thumb") === "1";
  const inline = thumb || searchParams.get("inline") === "1";

  const body = thumb
    ? await sharp(source)
        .resize(PLAYER_PHOTO_THUMB_SIDE, PLAYER_PHOTO_THUMB_SIDE, { fit: "cover" })
        .webp({ quality: 70 })
        .toBuffer()
    : inline
      ? source
      : await sharp(source).png().toBuffer();

  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: {
      "Content-Type": inline ? "image/webp" : "image/png",
      "Content-Disposition": inline
        ? "inline"
        : `attachment; filename="${playerPhotoDownloadFilename(coach)}"`,
      "Cache-Control": inline ? "private, max-age=300" : "private, no-store",
      "Content-Length": String(body.byteLength),
    },
  });
}
