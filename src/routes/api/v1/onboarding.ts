import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { getOnboarding, patchOnboarding } from "@/lib/pro-1-3.server";
async function body(request:Request):Promise<Record<string,unknown>>{try{const v=await request.json();return v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};}catch{throw new ApiError("invalid_body","Body inválido.",400);}}
export const Route = createFileRoute("/api/v1/onboarding")({server:{handlers:{OPTIONS:()=>corsPreflight(),GET:withAuth(async({requestId,ctx})=>jsonOk(await getOnboarding(ctx.userId),{requestId}),{jwtOnly:true}),PATCH:withAuth(async({request,requestId,ctx})=>{const b=await body(request);return jsonOk(await patchOnboarding(ctx.userId,{dismissed:b.dismissed===true}),{requestId});},{jwtOnly:true})}}});
