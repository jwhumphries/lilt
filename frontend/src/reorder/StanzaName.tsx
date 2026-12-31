export function StanzaName({heading}: {heading: string | null}) {
  return heading ?? <i>Untitled</i>;
}
