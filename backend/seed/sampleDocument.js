// A one-page PDF that says "<title>" and "Sample document for the CaterFlow demo",
// stored the way the app stores uploads (a base64 data URL). Used for demo applications.

const escapePdfText = text => String(text).replace(/[\\()]/g, char => `\\${char}`);

export const samplePdf = (title) => {
  const content = [
    'BT /F1 22 Tf 60 740 Td',
    `(${escapePdfText(title)}) Tj`,
    '0 -32 Td /F1 12 Tf (Sample document for the CaterFlow demo. Not a real record.) Tj',
    'ET'
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return `data:application/pdf;base64,${Buffer.from(pdf, 'latin1').toString('base64')}`;
};
