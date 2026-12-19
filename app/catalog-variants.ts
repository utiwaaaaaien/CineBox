// Previously one inventory ID covered both variants. Preserve its quantity and
// any custom name until the person preparing the kit checks the original list.
const variants = new Map<string, { alternativeId: string; original: string; alternative: string }>();
for (const slug of [
  "filter-classic-soft", "filter-black-pro-mist", "filter-pro-mist", "hollywood-black-magic",
  "black-diffusion-fx", "digital-diffusion", "fog",
]) {
  variants.set("eq-通用-4-5-65-" + slug + "-1-滤镜", {
    alternativeId: "apm-4565-" + slug + "-quarter", original: "1 级", alternative: "1/4 级",
  });
}
variants.set("eq-kino-flo-kino-flo-2-4-bank-2-灯光器材", {
  alternativeId: "apm-kino-flo-4ft-2bank", original: "2尺4排", alternative: "4尺2排",
});

export function variantReview(row: { id: string; reviewedVariantId?: string }) {
  return row.reviewedVariantId === row.id ? undefined : variants.get(row.id);
}

export function explicitVariant(id: string) {
  return variants.has(id) ? { reviewedVariantId: id } : {};
}
