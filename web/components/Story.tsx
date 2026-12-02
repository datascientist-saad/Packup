export function Story({ kicker, title, paragraphs }: { kicker?: string; title: string; paragraphs: string[] }) {
  return (
    <article className="container-page max-w-3xl py-14">
      {kicker && <p className="text-sm font-semibold text-orange">{kicker}</p>}
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">{title}</h1>
      {paragraphs.map((paragraph) => (
        <p key={paragraph.slice(0, 24)} className="mt-4 leading-relaxed text-[#3f3a34]">{paragraph}</p>
      ))}
    </article>
  );
}
