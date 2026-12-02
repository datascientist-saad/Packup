export default function GalleryPage() {
  const shots = ['/images/pizza.svg', '/images/takeaway.svg', '/images/bags.svg', '/images/mailer.svg', '/images/napkin.svg', '/images/pizza.svg'];
  return (
    <div className="container-page py-12">
      <h1 className="text-4xl font-semibold">Gallery</h1>
      <p className="mt-2 max-w-xl text-muted">Stock prints use the orange field and the navy arc. Your artwork replaces them once a quote is accepted.</p>
      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">
        {shots.map((src, index) => (
          <img key={`${src}-${index}`} src={src} alt="" className="aspect-square w-full rounded-3xl border border-line object-cover" />
        ))}
      </div>
    </div>
  );
}
