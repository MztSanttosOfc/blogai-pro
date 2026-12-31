// POST /api/v1/profile/avatar — foto de perfil.
// Aceita JSON { dataUrl: "data:image/jpeg;base64,..." } ou multipart com
// campo "file" (ou "avatar"). Validação real por conteúdo no servidor.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { AVATAR_MAX_BYTES, decodeAvatarDataUrl } from "@/lib/account-backend.shared";

const JsonBody = z.object({ dataUrl: z.string().min(1) }).strict();

export const Route = createFileRoute("/api/v1/profile/avatar")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const contentType = request.headers.get("content-type") ?? "";
          let bytes: Uint8Array | null = null;

          if (contentType.includes("multipart/form-data")) {
            const form = await request.formData().catch(() => null);
            const file = form?.get("file") ?? form?.get("avatar");
            if (!(file instanceof File)) {
              throw new ApiError("validation_error", "Envie o arquivo no campo file.", 422);
            }
            if (file.size > AVATAR_MAX_BYTES) {
              throw new ApiError("validation_error", "A foto deve ter no máximo 2 MB.", 422);
            }
            bytes = new Uint8Array(await file.arrayBuffer());
          } else {
            const raw = await request.json().catch(() => null);
            const parsed = JsonBody.safeParse(raw);
            if (!parsed.success) {
              throw new ApiError(
                "validation_error",
                "Envie JSON { dataUrl } ou multipart com campo file.",
                422,
              );
            }
            bytes = decodeAvatarDataUrl(parsed.data.dataUrl);
            if (!bytes) {
              throw new ApiError(
                "validation_error",
                "dataUrl inválida ou maior que 2 MB (use JPEG, PNG ou WebP).",
                422,
              );
            }
          }

          const { getAdminClient, uploadAvatarForUser } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await uploadAvatarForUser(admin, ctx.userId, bytes);
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
