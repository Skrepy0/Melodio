import MarkdownIt from 'markdown-it'

export function releaseNotesLink(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password)
      return url.href
  } catch {
    // Relative URLs and non-web protocols are not navigation targets here.
  }
  return undefined
}

const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false })
markdown.disable('image')
markdown.validateLink = (value) => releaseNotesLink(value) !== undefined

export function renderReleaseNotes(notes: string): string {
  return markdown.render(notes)
}
