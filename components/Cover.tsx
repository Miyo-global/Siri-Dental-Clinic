import Image from "next/image";

const TINTS: Record<string, string> = {
  treatments: "t-pain", comfort: "t-calm", family: "t-kids", "everyday-care": "t-sensitive",
};

export function Cover({ image, alt, glyph, categorySlug, categoryName, priority, sizes }: {
  image?: string | null; alt?: string | null; glyph?: string | null; categorySlug?: string | null; categoryName?: string | null; priority?: boolean; sizes?: string;
}) {
  const tint = TINTS[categorySlug || ""] || "t-implant";
  return (
    <div className={`cover ${tint}`}>
      {image ? (
        <Image src={image} alt={alt || ""} fill sizes={sizes || "(max-width: 600px) 100vw, 33vw"} priority={priority} />
      ) : (
        <>
          <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            {[44, 84, 132, 190, 258].map((r) => <circle key={r} cx="200" cy="150" r={r} />)}
          </svg>
          {glyph ? <span className="glyph" aria-hidden="true">{glyph}</span> : null}
        </>
      )}
      {categoryName ? <span className="tag">{categoryName}</span> : null}
    </div>
  );
}
