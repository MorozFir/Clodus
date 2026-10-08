export class InvalidTitleError extends Error {
  constructor(title) {
    super(`slugify: invalid title ${JSON.stringify(title)}`);
    this.name = 'InvalidTitleError';
  }
}

const MAX_LENGTH = 40;

export function slugify(title) {
  if (title === '') {
    throw new InvalidTitleError(title);
  }
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return slug.slice(0, MAX_LENGTH).replace(/^-+|-+$/g, '');
}
