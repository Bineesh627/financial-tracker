export interface ExportTable {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}

const fileSafe = (s: string) => s.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "report";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCSV(t: ExportTable) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [t.columns, ...t.rows].map((r) => r.map(esc).join(",")).join("\r\n");
  download(new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" }), `${fileSafe(t.title)}.csv`);
}

export async function exportExcel(t: ExportTable) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([t.columns, ...t.rows]);
  ws["!cols"] = t.columns.map((c, i) => ({
    wch: Math.min(40, Math.max(c.length, ...t.rows.map((r) => String(r[i] ?? "").length)) + 2),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, t.title.slice(0, 31).replace(/[\\/?*[\]:]/g, " "));
  XLSX.writeFile(wb, `${fileSafe(t.title)}.xlsx`);
}

export async function exportPDF(t: ExportTable) {
  const { default: jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: t.columns.length > 6 ? "landscape" : "portrait" });
  doc.setFontSize(16);
  doc.text(t.title, 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(`Generated ${new Date().toLocaleString("en-IN")}`, 14, 22);
  autoTable(doc, {
    startY: 27,
    head: [t.columns],
    body: t.rows.map((r) => r.map((c) => String(c ?? ""))),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [91, 75, 224] },
  });
  doc.save(`${fileSafe(t.title)}.pdf`);
}
