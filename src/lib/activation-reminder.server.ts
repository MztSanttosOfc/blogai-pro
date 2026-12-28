/**
 * Recuperação de cadastro sem artigo — parte de servidor (fila + varredura).
 *
 * Estado atual: NÃO há provedor de e-mail transacional configurado no
 * projeto (sem Resend/SendGrid/SMTP etc. no código nem nas variáveis do
 * Worker; o Cloudflare Email Routing só recebe e-mail, não envia). Por
 * isso este módulo só:
 *   1. varre contas elegíveis (dry-run/simulado, sem gravar nem enviar);
 *   2. com as flags ligadas, enfileira no máximo 1 lembrete por usuário
 *      na tabela public.activation_reminders (idempotente por UNIQUE);
 *   3. registra descadastro (opt-out) pelo token do link do e-mail.
 * O envio em si fica pendente de provedor: `sendQueuedReminders` não
 * dispara nada enquanto nenhum provedor estiver configurado.
 * Passo a passo de ativação: docs/ativacao-recuperacao.md.
 */
import {
  ACTIVATION_REMINDER_DELAY_DAYS,
  ACTIVATION_REMINDER_KIND,
  buildActivationReminderEmail,
  isEligibleForActivationReminder,
  maskEmail,
  readActivationReminderConfig,
  type ActivationCandidate,
} from "./activation-reminder";
import { APP_INFO } from "./app-info";

const BATCH_LIMIT = 100;

export interface ActivationScanResult {
  enabled: boolean;
  dryRun: boolean;
  /** false enquanto nenhum provedor de e-mail estiver configurado. */
  providerConfigured: boolean;
  /** true se a migration da fila ainda não foi aplicada no Supabase. */
  migrationPending: boolean;
  scanned: number;
  eligible: number;
  queued: number;
  sent: number;
  /** Amostra mascarada dos elegíveis (só em simulação). */
  sample: string[];
  note: string;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /activation_reminders/.test(error.message ?? "")
  );
}

/** Comparação em tempo constante para o segredo do cron. */
export function cronSecretMatches(provided: string | null, expected: string | null): boolean {
  if (!provided || !expected) return false;
  const a = new TextEncoder().encode(provided);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Varre contas sem artigo e, conforme as flags, simula ou enfileira.
 * Nunca envia e-mail: sem provedor configurado, `sent` é sempre 0.
 */
export async function runActivationReminderScan(options?: {
  /** Força simulação mesmo se o ambiente estiver liberado. Nunca força envio. */
  forceDryRun?: boolean;
  now?: Date;
}): Promise<ActivationScanResult> {
  const config = readActivationReminderConfig(process.env);
  const dryRun = config.dryRun || options?.forceDryRun === true;
  const now = options?.now ?? new Date();
  const base: ActivationScanResult = {
    enabled: config.enabled,
    dryRun,
    providerConfigured: config.providerConfigured,
    migrationPending: false,
    scanned: 0,
    eligible: 0,
    queued: 0,
    sent: 0,
    sample: [],
    note: "",
  };

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const cutoff = new Date(
    now.getTime() - ACTIVATION_REMINDER_DELAY_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: profiles, error: profilesError } = await supabaseAdmin
    .from("profiles")
    .select("id, email, full_name, created_at")
    .lte("created_at", cutoff)
    .not("email", "is", null)
    .order("created_at", { ascending: true })
    .limit(BATCH_LIMIT);
  if (profilesError) throw new Error("Falha ao listar contas para o lembrete.");
  if (!profiles || profiles.length === 0) {
    return { ...base, note: "Nenhuma conta antiga o bastante para o lembrete." };
  }
  base.scanned = profiles.length;
  const ids = profiles.map((profile) => profile.id);

  const [{ data: articleRows, error: articlesError }, remindersResult] = await Promise.all([
    supabaseAdmin.from("articles").select("user_id").in("user_id", ids).limit(1000),
    supabaseAdmin
      .from("activation_reminders")
      .select("user_id")
      .eq("kind", ACTIVATION_REMINDER_KIND)
      .in("user_id", ids),
  ]);
  if (articlesError) throw new Error("Falha ao conferir artigos das contas.");

  const withArticle = new Set((articleRows ?? []).map((row) => row.user_id));
  let alreadyQueued = new Set<string>();
  if (remindersResult.error) {
    if (!isMissingTableError(remindersResult.error)) {
      throw new Error("Falha ao conferir a fila de lembretes.");
    }
    // Migration ainda não aplicada: a simulação continua possível, mas
    // nada pode ser enfileirado (e, sem fila, nada pode ser enviado).
    base.migrationPending = true;
  } else {
    alreadyQueued = new Set((remindersResult.data ?? []).map((row) => row.user_id));
  }

  const candidates: ActivationCandidate[] = profiles.map((profile) => ({
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    createdAt: profile.created_at,
    articleCount: withArticle.has(profile.id) ? 1 : 0,
    alreadyQueued: alreadyQueued.has(profile.id),
  }));
  const eligible = candidates.filter((candidate) =>
    isEligibleForActivationReminder(candidate, now),
  );
  base.eligible = eligible.length;
  base.sample = eligible.slice(0, 10).map((candidate) => maskEmail(candidate.email ?? ""));

  if (dryRun || !config.enabled) {
    base.note = dryRun
      ? "Simulação (dry-run): nenhum e-mail enviado e nada gravado na fila."
      : "Desligado (ACTIVATION_REMINDER_ENABLED != true): nada gravado nem enviado.";
    return base;
  }

  if (base.migrationPending) {
    base.note =
      "Migration da fila ainda não aplicada no Supabase; nada enfileirado. " +
      "Aplique supabase/migrations/20261228020000_activation_reminders.sql.";
    return base;
  }

  if (eligible.length > 0) {
    // Idempotente: UNIQUE(user_id, kind) garante no máximo 1 lembrete por
    // usuário para sempre, mesmo com o cron rodando várias vezes.
    const { data: inserted, error: insertError } = await supabaseAdmin
      .from("activation_reminders")
      .upsert(
        eligible.map((candidate) => ({
          user_id: candidate.id,
          kind: ACTIVATION_REMINDER_KIND,
          status: "queued" as const,
          eligible_at: now.toISOString(),
        })),
        { onConflict: "user_id,kind", ignoreDuplicates: true },
      )
      .select("id");
    if (insertError) throw new Error("Falha ao enfileirar lembretes.");
    base.queued = inserted?.length ?? 0;
  }

  base.sent = await sendQueuedReminders(now);
  base.note = config.providerConfigured
    ? `Lembretes processados via Resend, limite de ${config.dailyLimit}/dia.`
    : "Lembretes enfileirados, mas nenhum enviado: RESEND_API_KEY ausente.";
  return base;
}


async function sendWithResend(params:{to:string;subject:string;text:string;html:string;idempotencyKey:string}):Promise<string>{
  const apiKey=process.env.RESEND_API_KEY;
  if(!apiKey) throw new Error("Resend não configurado.");
  const config=readActivationReminderConfig(process.env);
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json","Idempotency-Key":params.idempotencyKey},body:JSON.stringify({from:config.fromEmail,to:[params.to],reply_to:APP_INFO.supportEmail,subject:params.subject,text:params.text,html:params.html})});
  const data=(await response.json().catch(()=>null)) as {id?:string}|null;
  if(!response.ok||!data?.id) throw new Error(`Resend recusou o envio (HTTP ${response.status}).`);
  return data.id;
}

export async function sendActivationReminderTest(to:string):Promise<{sent:number;providerMessageId:string}>{
  const config=readActivationReminderConfig(process.env);
  const normalized=to.trim().toLowerCase();
  if(!config.testEmail||normalized!==config.testEmail) throw new Error("E-mail de teste não autorizado.");
  if(!config.providerConfigured) throw new Error("Resend não configurado.");
  const email=buildActivationReminderEmail({fullName:"Junnior",optOutUrl:"https://app.monzart.com.br/api/public/activation-reminder/opt-out?token=teste-controlado-sem-descadastro",supportEmail:APP_INFO.supportEmail});
  const providerMessageId=await sendWithResend({to:normalized,subject:`[Teste] ${email.subject}`,text:email.text,html:email.html,idempotencyKey:`activation-reminder-test/${new Date().toISOString().slice(0,16)}`});
  return {sent:1,providerMessageId};
}

async function sendQueuedReminders(now:Date):Promise<number>{
  const config=readActivationReminderConfig(process.env);
  if(!config.providerConfigured) return 0;
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const fortaleza=new Date(now.getTime()-3*60*60*1000);
  const dayStart=new Date(Date.UTC(fortaleza.getUTCFullYear(),fortaleza.getUTCMonth(),fortaleza.getUTCDate(),3,0,0)).toISOString();
  const {count,error:countError}=await supabaseAdmin.from("activation_reminders").select("id",{count:"exact",head:true}).eq("status","sent").gte("sent_at",dayStart);
  if(countError) throw new Error("Falha ao conferir limite diário.");
  const remaining=Math.max(0,config.dailyLimit-(count??0));
  if(remaining===0) return 0;
  const {data:queued,error}=await supabaseAdmin.from("activation_reminders").select("id,user_id").eq("status","queued").order("created_at",{ascending:true}).limit(remaining);
  if(error) throw new Error("Falha ao ler fila de lembretes.");
  let sent=0;
  for(const reminder of queued??[]){
    const {data:claimed}=await supabaseAdmin.from("activation_reminders").update({status:"sending",updated_at:now.toISOString()}).eq("id",reminder.id).eq("status","queued").select("id").maybeSingle();
    if(!claimed) continue;
    const {data:profile}=await supabaseAdmin.from("profiles").select("email,full_name").eq("id",reminder.user_id).maybeSingle();
    if(!profile?.email){await supabaseAdmin.from("activation_reminders").update({status:"skipped",last_error:"Perfil sem e-mail."}).eq("id",reminder.id);continue;}
    try{
      // prepare exige status queued; volta temporariamente apenas para gerar token.
      await supabaseAdmin.from("activation_reminders").update({status:"queued"}).eq("id",reminder.id).eq("status","sending");
      const email=await prepareActivationReminderEmail({reminderId:reminder.id,fullName:profile.full_name});
      const providerMessageId=await sendWithResend({to:profile.email,...email,idempotencyKey:`activation-reminder/${reminder.id}`});
      await supabaseAdmin.from("activation_reminders").update({status:"sent",sent_at:new Date().toISOString(),provider_message_id:providerMessageId,last_error:null,updated_at:new Date().toISOString()}).eq("id",reminder.id);
      sent++;
    }catch(err){
      const message=err instanceof Error?err.message:"Erro desconhecido no provedor.";
      await supabaseAdmin.from("activation_reminders").update({status:"skipped",last_error:message.slice(0,300),updated_at:new Date().toISOString()}).eq("id",reminder.id);
    }
  }
  return sent;
}

/**
 * Registra o descadastro a partir do token do link do e-mail.
 * O banco guarda só o hash SHA-256 do token, nunca o token em si.
 * Retorna true se algum lembrete foi marcado como descadastrado.
 */
export async function optOutActivationReminder(token: string): Promise<boolean> {
  if (!token || token.length < 20 || token.length > 200) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const tokenHash = await sha256Hex(token);
  const { data, error } = await supabaseAdmin
    .from("activation_reminders")
    .update({ status: "opted_out", opted_out_at: new Date().toISOString() })
    .eq("opt_out_token_hash", tokenHash)
    .neq("status", "opted_out")
    .select("id");
  if (error) {
    if (isMissingTableError(error)) return false;
    throw new Error("Falha ao registrar o descadastro.");
  }
  return (data?.length ?? 0) > 0;
}

/**
 * Prepara o conteúdo do lembrete de um usuário da fila, gerando um token
 * de descadastro novo (só o hash vai para o banco). Quem for ligar um
 * provedor de e-mail chama isto e envia `email` para o endereço do perfil;
 * depois marca a linha como `sent` com `sent_at` e `provider_message_id`.
 * Nada aqui dispara e-mail.
 */
export async function prepareActivationReminderEmail(params: {
  reminderId: string;
  fullName: string | null;
  appUrl?: string;
}): Promise<{ subject: string; text: string; html: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const appUrl = params.appUrl ?? "https://app.monzart.com.br";
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = [...tokenBytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const { error } = await supabaseAdmin
    .from("activation_reminders")
    .update({ opt_out_token_hash: await sha256Hex(token) })
    .eq("id", params.reminderId)
    .eq("status", "queued");
  if (error) throw new Error("Falha ao preparar o lembrete.");
  return buildActivationReminderEmail({
    fullName: params.fullName,
    optOutUrl: `${appUrl}/api/public/activation-reminder/opt-out?token=${token}`,
    supportEmail: APP_INFO.supportEmail,
    appUrl,
  });
}
