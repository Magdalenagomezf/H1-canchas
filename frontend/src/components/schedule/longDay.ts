/** "Viernes 8 de enero" */
export function longDay(iso: string): string {
  const text = new Date(iso + 'T12:00:00')
    .toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(',', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
