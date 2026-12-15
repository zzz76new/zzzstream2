
export function browserAccount() {
  if (typeof document === 'undefined') return '';
  return document.cookie.match(/(?:^|;\s*)streamx-account=(\d{4})(?:;|$)/)?.[1] ?? '';
}
