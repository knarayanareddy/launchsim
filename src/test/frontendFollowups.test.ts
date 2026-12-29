import { describe, it, expect } from "vitest";
import useSimulationSource from "@/hooks/useSimulation.ts?raw";
import wikiSource from "@/pages/Wiki.tsx?raw";
import studioSource from "@/pages/Studio.tsx?raw";
import authSource from "@/contexts/AuthContext.tsx?raw";

describe("frontend follow-up invariants", () => {
  it("never claims a timed-out client simulation refunded credits", () => {
    expect(useSimulationSource).not.toMatch(/credit was refunded/i);
    expect(useSimulationSource).toContain("It may still finish");
  });

  it("cleans up the simulation timeout on unmount", () => {
    expect(useSimulationSource).toMatch(/return \(\) => \{[\s\S]*clearTimeout\(timeoutId\)/);
  });

  it("Wiki labels its cards as demo content and does not open fake share tokens", () => {
    expect(wikiSource).toMatch(/Demo content/i);
    expect(wikiSource).not.toContain("/wiki/${sim.shareToken}");
    expect(wikiSource).toContain("Sample preview");
  });

  it("clears the Studio cooldown interval on unmount", () => {
    expect(studioSource).toMatch(/clearInterval\(cooldownRef\.current\)/);
  });

  it("AuthContext refreshes the profile after a referral and gates loading on it", () => {
    expect(authSource).toMatch(/processReferral[\s\S]*fetchProfile\(userId\)/);
    expect(authSource).toContain("setIsLoading(false)");
    expect(authSource).not.toContain("// Will be visible after profile refresh");
  });
});
