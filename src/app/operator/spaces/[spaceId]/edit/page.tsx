import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthShell, Notice, styles } from "@/lib/auth/ui/AuthShell";
import { getStaffRole } from "@/lib/auth/account-data";
import { operatorGate } from "@/lib/auth/gates";
import { firstParam, requireIdentity } from "@/lib/auth/page";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { AiError, AiRepository } from "@/lib/operator-ai/repository.server";
import { OperatorAiEditor } from "@/components/operator-ai/OperatorAiEditor";

export const metadata: Metadata = { title: "AI editor · OpenView", robots: { index: false } };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function Denied({ text }: { text: string }) {
  return (
    <AuthShell title="AI editor unavailable">
      <Notice tone="error" text={text} />
      <Link className={styles.link} href="/operator">
        Operator tools
      </Link>
    </AuthShell>
  );
}

// Page checks are a convenience; every API route and database function
// enforces the same rules independently.
export default async function OperatorAiEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ spaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { spaceId } = await params;
  const requestedScene = firstParam((await searchParams).sceneId);
  if (!uuid.test(spaceId)) notFound();
  const sceneId = requestedScene && uuid.test(requestedScene) ? requestedScene : null;
  const path = `/operator/spaces/${spaceId}/edit${sceneId ? `?sceneId=${sceneId}` : ""}`;
  const identity = await requireIdentity(path, { strict: true });
  const config = getSupabaseConfig()!;

  let staff: "admin" | "operator" | null;
  try {
    staff = await getStaffRole(config, identity);
  } catch {
    return <Denied text="Your access could not be checked. Try again shortly." />;
  }
  const gate = operatorGate(identity, staff);
  if (gate === "not-staff") return <Denied text="AI editing is only for OpenView operators." />;
  if (gate !== "allowed") redirect(`/operator/mfa?next=${encodeURIComponent(path)}`);

  try {
    const state = await new AiRepository(identity, config).spaceState(spaceId);
    if (state.canGenerate !== true) throw new AiError(403, "not_allowed", "");
  } catch (error) {
    if (error instanceof AiError && error.status === 403)
      return <Denied text="You have no active AI access for this client and space. An OpenView admin must grant expiring operator access." />;
    return <Denied text="The AI editor could not be loaded. Try again shortly." />;
  }
  return <OperatorAiEditor spaceId={spaceId} initialSceneId={sceneId} />;
}
