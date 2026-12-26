/**
 * Client-side CSV / JSON / Print operations report exporter.
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and adds UTF-8 BOM.
 */

function csvSafeCell(value) {
  const raw = value == null ? "" : String(value);
  const neutralized = /^[\t\r\n=+\-@|]|^\s+[=+\-@|]/.test(raw)
    ? `'${raw}`
    : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportToCSV(filename, columns, rows) {
  const headerLine = columns.map((c) => csvSafeCell(c.label || c.key)).join(",");
  const bodyLines = rows.map((row) =>
    columns
      .map((c) => {
        const val = typeof c.get === "function" ? c.get(row) : row?.[c.key];
        return csvSafeCell(val);
      })
      .join(",")
  );
  const csvContent = `\uFEFF${[headerLine, ...bodyLines].join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

export function exportToJSON(filename, payload) {
  const wrapped = {
    brand: "MONJED",
    exported_at: new Date().toISOString(),
    schema_version: "1.0",
    data: payload,
  };
  const blob = new Blob([JSON.stringify(wrapped, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  triggerDownload(blob, filename.endsWith(".json") ? filename : `${filename}.json`);
}

export function printOperationsReport(label = "Operations") {
  const prevTitle = document.title;
  const dateTag = new Date().toISOString().slice(0, 10);
  document.title = `MONJED-${label}-Report-${dateTag}`;
  try {
    window.print();
  } finally {
    setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  }
}
