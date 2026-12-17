// EN: Cached value with the time it was stored, in epoch milliseconds.
// RU: Значение кэша со временем сохранения в миллисекундах эпохи.
export interface Entry<T> {
  value: T;
  storedAt: number;
}
