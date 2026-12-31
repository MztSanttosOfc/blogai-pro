import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { registerNotificationDevice, removeNotificationDevice } from "@/lib/pro-1-3.server";
async function body(request:Request):Promise<Record<string,unknown>>{try{const v=await request.json();return v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};}catch{throw new ApiError("invalid_body","Body inválido.",400);}}
export const Route = createFileRoute("/api/v1/notifications/devices")({server:{handlers:{OPTIONS:()=>corsPreflight(),POST:withAuth(async({request,requestId,ctx})=>{const b=await body(request);return jsonOk(await registerNotificationDevice(ctx.userId,{token:String(b.token??""),platform:String(b.platform??"android"),enabled:b.enabled!==false}),{requestId});},{jwtOnly:true}),DELETE:withAuth(async({request,requestId,ctx})=>{const b=await body(request);return jsonOk(await removeNotificationDevice(ctx.userId,String(b.token??"")),{requestId});},{jwtOnly:true})}}});
