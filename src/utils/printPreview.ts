import dayjs from "dayjs";

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export interface PrintTableInput {
  title: string;
  subtitle?: string;
  filters?: { label: string; value: string }[];
  summary?: { label: string; value: string | number }[];
  headers: { label: string; align?: "left" | "center" | "right"; highlight?: boolean }[];
  rows: (string | number)[][];
  totals?: (string | number)[];
  notes?: string;
  author?: string;
  signature?: boolean;
}

/** Mở cửa sổ in sạch (chỉ chứa báo cáo, không dính UI modal) */
export const printPreviewTable = (input: PrintTableInput) => {
  const win = window.open("", "_blank", "width=1100,height=780");
  if (!win) return;

  const filtersHtml = input.filters?.length
    ? `<div class="filters">${input.filters.map((f) => `<span><b>${esc(f.label)}:</b> ${esc(f.value)}</span>`).join("")}</div>`
    : "";

  const summaryHtml = input.summary?.length
    ? `<div class="summary">${input.summary
        .map((s) => `<div class="stat"><div class="stat-l">${esc(s.label)}</div><div class="stat-v">${esc(s.value)}</div></div>`)
        .join("")}</div>`
    : "";

  const headHtml = input.headers
    .map(
      (h) =>
        `<th style="text-align:${h.align || "left"};${h.highlight ? "color:#c0392b;" : ""}">${esc(h.label)}</th>`,
    )
    .join("");

  const bodyHtml = input.rows
    .map(
      (r) =>
        `<tr>${r
          .map((c, idx) => `<td style="text-align:${input.headers[idx]?.align || "left"}">${esc(c)}</td>`)
          .join("")}</tr>`,
    )
    .join("");

  const totalHtml = input.totals
    ? `<tr class="total">${input.totals
        .map((c, idx) => `<td style="text-align:${input.headers[idx]?.align || "left"}">${esc(c)}</td>`)
        .join("")}</tr>`
    : "";

  const notesHtml = input.notes?.trim()
    ? `<div class="notes"><b>Ghi chú:</b><pre>${esc(input.notes.trim())}</pre></div>`
    : "";

  const sigHtml = input.signature
    ? `<div class="sig"><div>Ngày ${dayjs().format("DD")} tháng ${dayjs().format("MM")} năm ${dayjs().format("YYYY")}</div><div class="sig-title">NGƯỜI LẬP BIỂU</div><div class="sig-name">${esc(input.author || "")}</div></div>`
    : "";

  win.document.write(`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>${esc(input.title)}</title>
<style>
  @page { size: landscape; margin: 12mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #1e293b; margin: 0; padding: 16px; font-size: 12.5px; }
  .top { display: flex; justify-content: space-between; font-size: 11.5px; color: #475569; padding: 10px 14px; background: #f7f5ff; border-bottom: 2px solid #5b2ec4; border-radius: 6px 6px 0 0; margin-bottom: 12px; }
  .top b { color: #3b1a8c; font-size: 13px; }
  h1 { text-align: center; font-size: 17px; margin: 6px 0 4px; text-transform: uppercase; color: #1e1b4b; }
  .sub { text-align: center; font-style: italic; color: #64748b; margin-bottom: 10px; }
  .filters { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; font-size: 11.5px; margin-bottom: 12px; background: #f8fafc; border: 1px solid #dce1ec; padding: 6px 12px; border-radius: 6px; }
  .summary { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-bottom: 14px; }
  .stat { border: 1px solid #dce1ec; border-top: 3px solid #5b2ec4; background: #f3effd; border-radius: 6px; padding: 8px 14px; text-align: center; min-width: 110px; }
  .stat-l { font-size: 10.5px; color: #64748b; text-transform: uppercase; font-weight: 600; }
  .stat-v { font-size: 17px; font-weight: 700; color: #3b1a8c; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle; }
  th { background: #5b2ec4; color: #fff; font-weight: 600; text-transform: uppercase; font-size: 11px; }
  tr:nth-child(even) td { background: #faf9fe; }
  tr.total td { background: #ede9fe; font-weight: 700; color: #1e1b4b; border-top: 2px solid #5b2ec4; }
  .notes { margin-top: 12px; padding: 8px 12px; background: #f8fafc; border-left: 3px solid #5b2ec4; }
  .notes pre { font-family: inherit; white-space: pre-wrap; margin: 4px 0 0; }
  .sig { margin-top: 24px; float: right; text-align: center; min-width: 220px; }
  .sig-title { font-weight: 700; color: #1e1b4b; margin-top: 4px; }
  .sig-name { margin-top: 52px; font-weight: 700; color: #1e1b4b; }
</style>
</head>
<body>
  <div class="top">
    <div><b>Đ1 - KNHT</b> · Hệ thống quản lý công tác</div>
    <div>Xuất lúc ${dayjs().format("HH:mm DD/MM/YYYY")}${input.author ? ` · ${esc(input.author)}` : ""}</div>
  </div>
  <h1>${esc(input.title)}</h1>
  ${input.subtitle ? `<div class="sub">${esc(input.subtitle)}</div>` : ""}
  ${filtersHtml}
  ${summaryHtml}
  <table>
    <thead><tr>${headHtml}</tr></thead>
    <tbody>${bodyHtml || `<tr><td colspan="${input.headers.length}" style="text-align:center;color:#666;padding:16px">Không có dữ liệu phù hợp</td></tr>`}${totalHtml}</tbody>
  </table>
  ${notesHtml}
  ${sigHtml}
</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
};
