import { test } from 'node:test';
import assert from 'node:assert/strict';
import { samplePdf } from '../seed/sampleDocument.js';
import { isValidDocumentData } from '../utils/errors.js';

const decode = dataUrl => Buffer.from(dataUrl.split(',')[1], 'base64').toString('latin1');

test('sample documents are PDF data URLs the app accepts', () => {
  const doc = samplePdf('Business registration');
  assert.ok(doc.startsWith('data:application/pdf;base64,'));
  assert.ok(isValidDocumentData(doc));
});

test('sample documents are well-formed PDFs showing their title', () => {
  const pdf = decode(samplePdf('Food handling licence'));
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.trimEnd().endsWith('%%EOF'));
  assert.ok(pdf.includes('(Food handling licence) Tj'));
  // startxref must point at the xref table, or viewers call the file damaged
  const offset = Number(pdf.match(/startxref\s+(\d+)/)[1]);
  assert.equal(pdf.slice(offset, offset + 4), 'xref');
});

test('titles cannot break out of the PDF text string', () => {
  const pdf = decode(samplePdf(String.raw`A (tricky) \ title`));
  assert.ok(pdf.includes(String.raw`(A \(tricky\) \\ title) Tj`));
});
