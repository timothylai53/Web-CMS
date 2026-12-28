// "12 Jalan Mawar, Seksyen 7, Shah Alam, Selangor" -> "Shah Alam, Selangor"
export const deriveArea = (address) => String(address || '')
  .split(',')
  .map(part => part.trim())
  .filter(Boolean)
  .slice(-2)
  .join(', ');
