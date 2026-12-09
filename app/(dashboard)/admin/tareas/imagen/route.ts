import { NextResponse } from "next/server";
import sharp from "sharp";

import { requireRosterWriteAccess } from "@/lib/roster/auth";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  isTaskImagePath,
  TASK_IMAGE_THUMB_SIDE,
  TASK_IMAGES_BUCKET,
} from "@/lib/tasks/images";

/** Imagen adjunta a una tarea (solo admin y manager). `?thumb=1` devuelve la miniatura. */
export async function GET(request: Request) {
  await requireRosterWriteAccess();

  const params = new URL(request.url).searchParams;
  const path = params.get("path");
  if (!isTaskImagePath(path)) return new NextResponse("Imagen no encontrada", { status: 404 });

  const { data, error } = await createServiceRoleClient().storage.from(TASK_IMAGES_BUCKET).download(path);
  if (error || !data) return new NextResponse("Imagen no encontrada", { status: 404 });

  const source = Buffer.from(await data.arrayBuffer());

  if (params.get("thumb") === "1") {
    try {
      const small = await sharp(source)
        .resize(TASK_IMAGE_THUMB_SIDE, TASK_IMAGE_THUMB_SIDE, { fit: "cover" })
        .webp({ quality: 70 })
        .toBuffer();
      return new NextResponse(new Uint8Array(small), {
        status: 200,
        headers: {
          "Content-Type": "image/webp",
          "Content-Disposition": "inline",
          "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
          "Content-Length": String(small.byteLength),
        },
      });
    } catch {
      return new NextResponse("No se pudo reducir la imagen", { status: 500 });
    }
  }

  return new NextResponse(new Uint8Array(source), {
    status: 200,
    headers: {
      "Content-Type": data.type || "image/webp",
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
      "Content-Length": String(source.byteLength),
    },
  });
}
