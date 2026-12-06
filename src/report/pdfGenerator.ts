import { CalculationReportData } from '../domain/types.ts';

function sanitizePdfText(text: string): string {
  return text
    .replace(/→/g, '->')
    .replace(/—|–/g, '-')
    .replace(/€/g, 'EUR ')
    .replace(/£/g, 'GBP ')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLine(text: string, maxChars = 84): string[] {
  const clean = text.replace(/→/g, '->').replace(/—|–/g, '-');
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        const chunk = word.slice(i, i + maxChars);
        if (chunk.length === maxChars) {
          lines.push(chunk);
        } else {
          current = chunk;
        }
      }
      continue;
    }

    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface PdfLine {
  text: string;
  bold?: boolean;
  size?: number;
  spaceBefore?: number;
}

/**
 * Generates a standards-compliant PDF 1.4 document binary Blob directly in TypeScript
 * without external PDF library dependencies or popup windows.
 */
export function generateCalculationReportPdf(
  report: CalculationReportData
): Blob {
  const s = report.summary;
  const t = report.technicalDetails;

  const rawLines: PdfLine[] = [
    { text: 'PIPSTINE - POSITION SIZING & RISK REPORT', bold: true, size: 14 },
    { text: 'Precision in Every Position.', size: 10 },
    { text: `Report ID: ${report.reportId}   |   Generated: ${report.generatedAt}`, size: 9, spaceBefore: 4 },

    { text: 'CALCULATION SUMMARY', bold: true, size: 11, spaceBefore: 12 },
    { text: `Instrument: ${s.instrument}`, size: 9 },
    { text: `Asset Category: ${s.assetCategory}   |   Direction: ${s.direction}`, size: 9 },
    { text: `Account Balance: ${s.accountBalance}`, size: 9 },
    { text: `Entry Price: ${s.entryPrice}   |   Stop-Loss: ${s.stopLossPrice}   |   Take-Profit: ${s.takeProfitPrice}`, size: 9 },
    { text: `Risk Percentage: ${s.plannedRiskPercent}   |   Monetary Risk Budget: ${s.plannedMonetaryRisk}`, size: 9 },
    { text: `Calculated Position Size: ${s.calculatedPositionSize}`, bold: true, size: 10, spaceBefore: 3 },
    { text: `Actual Monetary Risk: ${s.actualMonetaryRisk} (${s.actualRiskPercent})`, bold: true, size: 9 },
    { text: `Estimated Loss at Stop-Loss (price risk): ${s.estimatedLossAtStopLoss}`, size: 9 },
    { text: `Estimated Transaction Cost: ${s.estimatedTotalCost}`, size: 9 },
    { text: `Estimated Net Risk (incl. costs): ${s.estimatedNetRisk}`, size: 9 },
    { text: `Stop-Loss Distance: ${s.stopLossDistance}`, size: 9 },
    { text: `Take-Profit Distance: ${s.takeProfitDistance}`, size: 9 },
    { text: `Risk-to-Reward Ratio: ${s.riskRewardRatio}`, size: 9 },
    { text: `Estimated Profit at Take-Profit: ${s.estimatedProfitAtTakeProfit}`, size: 9 },

    { text: 'TECHNICAL CALCULATION DETAILS', bold: true, size: 11, spaceBefore: 12 },
    { text: `Contract Specification: ${t.contractSpecification}`, size: 9 },
    { text: `Specification Status: ${t.specificationStatus}`, size: 9 },
    { text: `Specification Source: ${t.specificationSource}`, size: 9 },
    { text: `Specification Version: ${t.specificationVersion}`, size: 9 },
    { text: `Unit Values: ${t.unitValue}`, size: 9 },
    { text: `Currency Conversion Rate: ${t.currencyConversionRate}`, size: 9 },
    { text: `Conversion Source: ${t.conversionSource}`, size: 9 },
    { text: `Data Timestamps: ${t.dataTimestamps}`, size: 9 },
    { text: `Volume Constraints: ${t.volumeIncrement}`, size: 9 },
    { text: `Rounding Method: ${t.roundingMethod}`, size: 9 },
    { text: `Trading Costs: ${t.estimatedCostsStatus}`, size: 9 },

    { text: 'WARNINGS & LIMITATIONS', bold: true, size: 11, spaceBefore: 12 },
  ];

  if (t.warningsAndLimitations.length === 0) {
    rawLines.push({ text: '- None reported.', size: 9 });
  } else {
    for (const w of t.warningsAndLimitations) {
      rawLines.push({ text: `- ${w}`, size: 9 });
    }
  }

  rawLines.push({
    text: `Notice: ${report.disclaimer}`,
    size: 8,
    spaceBefore: 10,
  });

  // Paginate onto US Letter (612 x 792 pt)
  const pages: string[][] = [[]];
  let y = 748;

  for (const item of rawLines) {
    y -= item.spaceBefore ?? 0;
    const fontSize = item.size ?? 9;
    const lineHeight = fontSize + 4;
    const wrapped = wrapLine(item.text, fontSize >= 12 ? 68 : 88);

    for (const seg of wrapped) {
      if (y < 54) {
        pages.push([]);
        y = 748;
      }
      const fontKey = item.bold ? '/F2' : '/F1';
      const cmd = `BT ${fontKey} ${fontSize} Tf 48 ${y} Td (${sanitizePdfText(seg)}) Tj ET`;
      pages[pages.length - 1].push(cmd);
      y -= lineHeight;
    }
  }

  // Assemble PDF objects
  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
  const pageObjNums: number[] = [];
  let nextObjNum = 5;

  const pageEntries: Array<{ pageNum: number; contentNum: number; stream: string }> = [];
  for (const pageCmds of pages) {
    const contentNum = nextObjNum++;
    const pageNum = nextObjNum++;
    pageObjNums.push(pageNum);
    pageEntries.push({
      pageNum,
      contentNum,
      stream: pageCmds.join('\n'),
    });
  }

  objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;
  objects[3] = '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';
  objects[4] = '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n';

  for (const entry of pageEntries) {
    objects[entry.contentNum] =
      `${entry.contentNum} 0 obj\n<< /Length ${entry.stream.length} >>\nstream\n${entry.stream}\nendstream\nendobj\n`;
    objects[entry.pageNum] =
      `${entry.pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${entry.contentNum} 0 R >>\nendobj\n`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = pdf.length;
    pdf += objects[i];
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Blob([pdf], { type: 'application/pdf' });
}
