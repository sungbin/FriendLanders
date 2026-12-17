import type { ConstructionOrderView } from 'game-core';

import { sheetHeader, sheetLine } from './sheet';

export function constructionSelection(
  selection: string,
  orderId: string | null,
  orders: readonly ConstructionOrderView[],
): string {
  if (orderId === null) {
    return selection;
  }

  const order = orders.find((item) => item.orderId === orderId);

  if (order === undefined) {
    return selection;
  }

  const lines = order.lines
    .map(
      (line) => `${line.resourceId} ${line.delivered}/${line.required} carrying ${line.carrying}`,
    )
    .join(', ');
  const progress = order.status === 'building' ? ` ${Math.round(order.progress * 100)}%` : '';
  return `${selection} ${order.status}${progress} ${lines}`;
}

export function mountConstructionList(): {
  update: (orders: readonly ConstructionOrderView[]) => void;
} {
  const root = document.createElement('section');
  root.id = 'construction-list';
  root.className = 'sheet';
  document.body.append(root);
  let signature = '';

  return {
    update(orders: readonly ConstructionOrderView[]): void {
      root.hidden = false;
      const next = JSON.stringify(orders);

      if (next === signature) {
        return;
      }

      signature = next;
      root.replaceChildren(sheetHeader('건설'));

      if (orders.length === 0) {
        root.append(sheetLine('진행 중인 건설이 없습니다.'));
        return;
      }

      for (const order of orders) {
        const need = order.lines
          .map((line) => `${line.resourceId} ${line.delivered}/${line.required}`)
          .join(', ');
        const progress = order.status === 'building' ? ` ${Math.round(order.progress * 100)}%` : '';
        root.append(
          sheetLine(`${order.sequence}. ${order.kind} ${order.status}${progress} ${need}`),
        );
      }
    },
  };
}
