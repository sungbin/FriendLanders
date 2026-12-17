export function sheetHeader(title: string): HTMLElement {
  const header = document.createElement('header');
  header.className = 'sheet-head';
  const heading = document.createElement('h2');
  heading.className = 'sheet-title';
  heading.textContent = title;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'card-close';
  close.setAttribute('aria-label', '닫기');
  close.textContent = '×';
  close.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('ui-dock-close'));
  });
  header.append(heading, close);
  return header;
}

export function sheetLine(text: string): HTMLParagraphElement {
  const row = document.createElement('p');
  row.textContent = text;
  return row;
}

export function stopMapInput(root: HTMLElement): void {
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'click', 'contextmenu']) {
    root.addEventListener(type, (event) => {
      event.stopPropagation();
    });
  }
}
