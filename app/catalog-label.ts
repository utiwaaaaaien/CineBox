// Strip editorial qualifiers from inventory labels and pasted legacy names.
// Keep the useful part of a mixed suffix, e.g. focal lengths or a mount.
export function catalogLabel(text: string): string {
  return text.replace(/[（(]([^（）()]*)[）)]/gu, (suffix, body: string) => {
    const parts = body.split("，");
    const facts = parts.filter(part => !/(?:未注明|未指定|未确认|待核(?:实|验)?|待确认|需核实)$/.test(part));
    if (facts.length === parts.length) return suffix;
    return facts.length ? "（" + facts.join("，") + "）" : "";
  }).replace(/\s*型号待核验$/, "").trim();
}
