import { describe, it, expect } from "vitest";
import notionSrc from "../../supabase/functions/notion-export/index.ts?raw";
import sendEmailSrc from "../../supabase/functions/send-email/index.ts?raw";
import corsSrc from "../../supabase/functions/_shared/cors.ts?raw";
import followupMigration from "../../supabase/migrations/20261229000000_security_followups.sql?raw";

describe("edge function hardening follow-ups", () => {
  it("notion-export allows both unlimited and enterprise plan tiers", () => {
    expect(notionSrc).toMatch(/plan_tier\s*!==\s*"unlimited"/);
    expect(notionSrc).toMatch(/plan_tier\s*!==\s*"enterprise"/);
  });

  it("notion-export validates page ids as UUID or 32 hex", () => {
    expect(notionSrc).not.toContain('replace(/-/g, "-")');
    expect(notionSrc).toMatch(/uuidPattern/);
    expect(notionSrc).toMatch(/hex32Pattern/);
  });

  it("send-email uses constant-time service key compare and own-property lookup", () => {
    expect(sendEmailSrc).not.toMatch(/token\s*===\s*serviceKey/);
    expect(sendEmailSrc).toMatch(/constantTimeEquals\(token,\s*serviceKey\)/);
    expect(sendEmailSrc).toMatch(/Object\.hasOwn\(templateBuilders,\s*templateName\)/);
    expect(sendEmailSrc).toMatch(/typeof builder !== "function"/);
  });

  it("send-email escapes template data in HTML output", () => {
    expect(sendEmailSrc).toContain("const esc = (value: unknown)");
    expect(sendEmailSrc).toMatch(/const scoreText = esc\(score\)/);
    expect(sendEmailSrc).toMatch(/const creditsText = esc\(credits_remaining\)/);
    expect(sendEmailSrc).toMatch(/const planLabel = esc\(/);
  });

  it("shared report migration returns explicit columns without private fields", () => {
    expect(followupMigration).toMatch(/DROP FUNCTION IF EXISTS public\.get_shared_simulation\(text\)/);
    expect(followupMigration).toMatch(/RETURNS TABLE/);
    expect(followupMigration).not.toMatch(/SELECT\s+\*\s+FROM public\.simulations/);
    expect(followupMigration).not.toMatch(/RETURNS SETOF public\.simulations/);
    const selectStart = followupMigration.indexOf("  SELECT\n");
    const fromStart = followupMigration.indexOf("  FROM public.simulations");
    expect(selectStart).toBeGreaterThan(-1);
    expect(fromStart).toBeGreaterThan(selectStart);
    const selectList = followupMigration.slice(selectStart, fromStart);
    expect(selectList).not.toMatch(/\bs\.user_id\b/);
    expect(selectList).not.toMatch(/\bs\.share_token\b/);
    expect(selectList).not.toMatch(/\bs\.group_id\b/);
    expect(followupMigration).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.get_shared_simulation\(text\) TO anon, authenticated/,
    );
  });

  it("CORS loopback origins require an explicit opt-in flag", () => {
    expect(corsSrc).toMatch(/ALLOW_LOCALHOST_ORIGINS/);
    expect(corsSrc).toMatch(/allowLocalhost !== "true" && allowLocalhost !== "1"/);
  });
});
