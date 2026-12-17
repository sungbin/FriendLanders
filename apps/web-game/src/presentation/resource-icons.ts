import { resourceVisual } from './resource-visual';

/** Small HUD marks. These are presentation drawings, not imported game assets. */

function svg(): SVGSVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('viewBox', '0 0 32 32');
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function shape(
  parent: SVGSVGElement,
  tag: 'rect' | 'path' | 'circle',
  attributes: Record<string, string>,
): void {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);

  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }

  parent.append(element);
}

function woodIcon(): SVGSVGElement {
  const visual = resourceVisual('wood');
  const icon = svg();
  shape(icon, 'rect', {
    x: '7',
    y: '8',
    width: '18',
    height: '6',
    rx: '3',
    fill: visual.primaryColor,
  });
  shape(icon, 'rect', {
    x: '7',
    y: '16',
    width: '18',
    height: '6',
    rx: '3',
    fill: visual.primaryColor,
  });
  shape(icon, 'circle', { cx: '8', cy: '11', r: '2.2', fill: visual.secondaryColor });
  shape(icon, 'circle', { cx: '8', cy: '19', r: '2.2', fill: visual.secondaryColor });
  shape(icon, 'circle', { cx: '24', cy: '11', r: '2.2', fill: visual.secondaryColor });
  shape(icon, 'circle', { cx: '24', cy: '19', r: '2.2', fill: visual.secondaryColor });
  return icon;
}

function stoneIcon(): SVGSVGElement {
  const visual = resourceVisual('stone');
  const icon = svg();
  shape(icon, 'path', {
    d: 'M8 22 L7 14 L12 8 L22 9 L26 16 L23 23 Z',
    fill: visual.primaryColor,
  });
  shape(icon, 'path', {
    d: 'M12 8 L14 15 L22 9',
    fill: 'none',
    stroke: visual.secondaryColor,
    'stroke-width': '1.4',
  });
  return icon;
}

function foodIcon(): SVGSVGElement {
  const visual = resourceVisual('food');
  const icon = svg();
  shape(icon, 'rect', {
    x: '8',
    y: '12',
    width: '16',
    height: '13',
    rx: '4',
    fill: visual.primaryColor,
  });
  shape(icon, 'rect', {
    x: '11',
    y: '8',
    width: '10',
    height: '6',
    rx: '2',
    fill: visual.secondaryColor,
  });
  shape(icon, 'rect', { x: '15', y: '10', width: '2', height: '4', fill: visual.primaryColor });
  return icon;
}

function neutralIcon(): SVGSVGElement {
  const visual = resourceVisual('unknown');
  const icon = svg();
  shape(icon, 'rect', {
    x: '8',
    y: '8',
    width: '16',
    height: '16',
    rx: '3',
    fill: visual.primaryColor,
  });
  return icon;
}

export function resourceIcon(id: string): SVGSVGElement {
  const icon = resourceVisual(id).hudIcon;

  if (icon === 'wood') {
    return woodIcon();
  }

  if (icon === 'stone') {
    return stoneIcon();
  }

  if (icon === 'food') {
    return foodIcon();
  }

  return neutralIcon();
}
