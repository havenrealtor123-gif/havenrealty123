export function templateSlug(name: string) {
  return name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '');
}

export function importCandidate(base: string, attempt: number) {
  const suffix = attempt === 1 ? '' : `-${attempt}`;
  return base.slice(0, 60 - suffix.length).replace(/-+$/g, '') + suffix;
}

export function suggestedTemplateName(filename: string) {
  return filename.replace(/\.(zip|html)$/i, '').replace(/^haven[-_ ]mod[eè]le[-_ ]/i, '')
    .replace(/[-_ ]v\d+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60);
}
