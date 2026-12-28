// Turns assistant replies into lines of { text, bold } parts so they render with {{ }}
// (no v-html): **double asterisks** mark bold, newlines split lines.
export function toRichLines(text) {
  if (!text) return []
  return String(text).split(/\r?\n/).map((line) => {
    const parts = []
    const pattern = /\*\*(.+?)\*\*/g
    let last = 0
    let match
    while ((match = pattern.exec(line)) !== null) {
      if (match.index > last) parts.push({ text: line.slice(last, match.index), bold: false })
      parts.push({ text: match[1], bold: true })
      last = pattern.lastIndex
    }
    if (last < line.length) parts.push({ text: line.slice(last), bold: false })
    return parts
  })
}
