import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { createSupportTicket, listSupportTickets } from "@/lib/pro-1-3.server";
async function body(request:Request):Promise<Record<string,unknown>>{try{const v=await request.json();return v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};}catch{throw new ApiError("invalid_body","Body inválido.",400);}}
export const Route = createFileRoute("/api/v1/support/tickets/")({server:{handlers:{OPTIONS:()=>corsPreflight(),GET:withAuth(async({requestId,ctx})=>jsonOk(await listSupportTickets(ctx.userId),{requestId}),{jwtOnly:true}),POST:withAuth(async({request,requestId,ctx})=>{const b=await body(request);const subject=String(b.subject??"").trim();const message=String(b.message??"").trim();if(subject.length<3||message.length<10)throw new ApiError("validation_error","Informe assunto e mensagem com pelo menos 10 caracteres.",422);return jsonOk(await createSupportTicket(ctx.userId,{subject,message,category:String(b.category??"geral")}),{requestId,status:201});},{jwtOnly:true})}}});
