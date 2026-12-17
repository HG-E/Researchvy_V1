import { ImageResponse } from "next/og";
import { getSharedResult, TIER_LABEL } from "@/lib/scorecard/share";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Researcher Visibility Scorecard result";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await getSharedResult(token);
  const tier = r ? (TIER_LABEL[r.tier] ?? TIER_LABEL.invisible) : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
          backgroundColor: "#0F172A", padding: "64px", fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, color: "#60A5FA", textTransform: "uppercase" }}>
          Researchvy · Visibility Scorecard
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          {r && tier ? (
            <>
              <div style={{ display: "flex", alignItems: "flex-end" }}>
                <span style={{ fontSize: 200, fontWeight: 700, color: "#F9FAFB", lineHeight: 1 }}>{r.score}</span>
                <span style={{ fontSize: 64, color: "#64748B", marginBottom: 24, marginLeft: 8 }}>/100</span>
              </div>
              <div style={{ fontSize: 48, fontWeight: 700, color: tier.color, marginTop: 8 }}>{tier.label}</div>
            </>
          ) : (
            <div style={{ fontSize: 72, fontWeight: 700, color: "#F9FAFB" }}>How findable is your research?</div>
          )}
        </div>

        <div style={{ display: "flex", fontSize: 30, color: "#CBD5E1" }}>
          How findable is your research? Get your free score at researchvy.com
        </div>
      </div>
    ),
    size,
  );
}
