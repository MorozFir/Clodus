// EN: Returns the items of a 1-based page of the given size.
// RU: Возвращает элементы страницы с номером от 1 и заданным размером.
export function paginate(items, page, size) {
  if (size < 0) {
    throw new RangeError(`size must be a positive integer: ${size}`);
  }
  const start = (page - 1) * size;
  return items.slice(start, start + size);
}
