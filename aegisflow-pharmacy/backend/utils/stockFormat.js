export const breakdownUnits = (totalBaseQty, units) => {
  const sortedUnits = [...units].sort((a, b) => b.base_qty - a.base_qty);
  const parts = [];
  let left = totalBaseQty;

  for (const unit of sortedUnits) {
    const count = Math.floor(left / unit.base_qty);

    if (count > 0) {
      parts.push({ unit_name: unit.unit_name, count });
      left -= count * unit.base_qty;
    }
  }

  return parts;
};

export const describeBreakdown = (parts) => {
  if (parts.length === 0) {
    return '0';
  }

  return parts.map((part) => `${part.count} ${part.unit_name}`).join(', ');
};