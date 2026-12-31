export function removePlaceholderText(svg) {
  svg.querySelectorAll?.('text, tspan').forEach((text) => {
    if (shouldPreserveTextNode(text)) return;
    const cleaned = text.dataset?.pipetoolsPlaceholderCleaned === 'true';
    const value = String(text.textContent || '').trim();
    if (cleaned && (!value || /^[-–—]+$/.test(value))) text.remove();
  });
}

function shouldPreserveTextNode(text) {
  return text.dataset?.pipetoolsSourceBacked === 'true'
    || text.dataset?.pipetoolsPipe1ValueSlot === 'true'
    || text.dataset?.pipetoolsVlfl1ValueSlot === 'true'
    || Boolean(text.dataset?.pipetoolsSlotKey)
    || Boolean(text.getAttribute?.('data-pipetools-slot-key'));
}

export function suppressCadColorDashPlaceholders(svg) {
  svg?.querySelectorAll?.('line').forEach((line) => {
    const stroke = String(line.getAttribute('stroke') || '').replace(/\s+/g, '').toLowerCase();
    const isBlue = stroke === 'rgb(0,0,255)' || stroke === '#0000ff' || stroke === 'blue';
    const isYellow = stroke === 'rgb(255,255,0)' || stroke === '#ffff00' || stroke === 'yellow';
    const isMagenta = stroke === 'rgb(255,0,255)' || stroke === '#ff00ff' || stroke === 'magenta';
    if (!isYellow && !isMagenta && !isBlue) return;
    const dx = Math.abs(Number(line.getAttribute('x2') || 0) - Number(line.getAttribute('x1') || 0));
    const dy = Math.abs(Number(line.getAttribute('y2') || 0) - Number(line.getAttribute('y1') || 0));
    if ((isBlue && dy <= 15 && dx <= 900) || (isYellow && dy <= 15 && dx <= 900) || (isMagenta && Math.hypot(dx, dy) <= 250)) {
      line.setAttribute('display', 'none');
      line.dataset.pipetoolsCadPlaceholder = isBlue ? 'blue' : isYellow ? 'yellow' : 'magenta';
    }
  });
}
