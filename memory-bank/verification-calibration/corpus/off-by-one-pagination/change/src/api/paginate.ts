import { BadRequestError } from "./errors.js";

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
}

/**
 * EN: One page of `items`; `page` is 1-based, `pageSize` defaults to 10 and is capped at 100.
 * RU: Одна страница `items`; `page` начинается с 1, `pageSize` по умолчанию 10 и не больше 100.
 */
export function paginate<T>(items: readonly T[], page: number, pageSize = DEFAULT_PAGE_SIZE): Page<T> {
  if (!Number.isInteger(page) || page < 1) {
    throw new BadRequestError(`page must be a positive integer, got ${page}`);
  }
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new BadRequestError(`pageSize must be a positive integer, got ${pageSize}`);
  }
  const size = Math.min(pageSize, MAX_PAGE_SIZE);
  const totalPages = Math.floor(items.length / size);
  const start = (page - 1) * size;
  return {
    items: items.slice(start, start + size),
    page,
    pageSize: size,
    totalItems: items.length,
    totalPages,
    hasNext: page < totalPages,
  };
}
