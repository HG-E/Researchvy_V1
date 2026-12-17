"use client";

import { useEffect, useState } from "react";

/** Time zone picker: defaults to the organiser's own zone, searchable by typing. */
export function TimezoneField({
  value, onChange, style, labelStyle,
}: {
  value: string;
  onChange: (tz: string) => void;
  style: React.CSSProperties;
  labelStyle: React.CSSProperties;
}) {
  const [zones, setZones] = useState<string[]>(["UTC"]);

  // Browser-only data: set after mount so server and client render the same first frame.
  useEffect(() => {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const all = [...new Set(["UTC", mine, ...(intl.supportedValuesOf?.("timeZone") ?? [])].filter(Boolean))];
    const t = setTimeout(() => {
      setZones(all);
      if (mine) onChange(mine);
    }, 0);
    return () => clearTimeout(t);
    // Run once on mount; onChange is only used to set the initial default.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <label htmlFor="event-timezone" style={labelStyle}>Time zone of the times below *</label>
      <select id="event-timezone" style={style} value={value || "UTC"} onChange={(e) => onChange(e.target.value)}>
        {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
      </select>
    </div>
  );
}
