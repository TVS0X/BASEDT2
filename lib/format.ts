export function formatWebsite(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

export function formatDate(value: string, options: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString('es', options)
}
