// EN: Errors of the autonomy module.
// RU: Ошибки модуля автономности.

/**
 * EN: Raised by a function whose body is not written yet.
 * RU: Выбрасывается функцией, тело которой еще не написано.
 */
export class NotImplementedError extends Error {
  override name = "NotImplementedError";
}
