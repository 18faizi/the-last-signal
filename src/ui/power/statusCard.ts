/** Shared look of the small read-outs in the lower corners of the screen. */
export const STATUS_CARD_STYLE: Partial<CSSStyleDeclaration> = {
  minWidth: '190px',
  padding: '10px 14px',
  background: 'rgba(10, 14, 20, 0.72)',
  border: '1px solid rgba(70, 95, 125, 0.35)',
  borderRadius: '4px',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: '12px',
  color: '#dbe5ef',
  zIndex: '7000',
  pointerEvents: 'none',
};

/** Fills a card with a heading and label/value rows. */
export function renderStatusCard(
  parent: HTMLElement,
  title: string,
  rows: ReadonlyArray<readonly [label: string, value: string]>,
): void {
  const heading = document.createElement('div');
  heading.textContent = title;
  Object.assign(heading.style, { fontWeight: '600', color: '#e8c27a', marginBottom: '6px' });
  const lines = rows.map(([label, value]) => {
    const row = document.createElement('div');
    Object.assign(row.style, {
      display: 'flex',
      justifyContent: 'space-between',
      gap: '18px',
      lineHeight: '1.55',
    });
    const name = document.createElement('span');
    name.textContent = label;
    name.style.color = '#8fa3b7';
    const reading = document.createElement('span');
    reading.textContent = value;
    row.append(name, reading);
    return row;
  });
  parent.replaceChildren(heading, ...lines);
}
