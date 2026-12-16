import type { ConstructionOrderView } from 'game-core';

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
  root.hidden = true;
  document.body.append(root);
  let signature = '';

  return {
    update(orders: readonly ConstructionOrderView[]): void {
      root.hidden = orders.length === 0;
      const next = JSON.stringify(orders);

      if (next === signature) {
        return;
      }

      signature = next;
      root.replaceChildren();

      if (orders.length === 0) {
        return;
      }
      const title = document.createElement('p');
      title.textContent = 'Construction';
      root.append(title);

      for (const order of orders) {
        const row = document.createElement('p');
        const need = order.lines
          .map((line) => `${line.resourceId} ${line.delivered}/${line.required}`)
          .join(', ');
        row.textContent = `${order.sequence}. ${order.kind} ${order.status} ${need}`;
        root.append(row);
      }
    },
  };
}
