'use client';

import { FormEvent, useState } from 'react';
import { formatQAR } from '@/lib/currency';
import { get, post } from '@/lib/api';
import { useData, PanelState } from '@/lib/use-data';
import { Category, Product } from '@/lib/types';
import { useEffect } from 'react';

export default function FactoryProducts() {
  const products = useData<Product[]>('/factory/products');
  const [categories, setCategories] = useState<Category[]>([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    get<Category[]>('/categories').then(setCategories).catch(() => undefined);
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const price = String(form.get('price') || '');
    const threshold = String(form.get('threshold') || '');
    try {
      await post('/factory/products', {
        name: form.get('name'),
        nameAr: form.get('nameAr') || form.get('name'),
        description: form.get('description'),
        descriptionAr: form.get('description'),
        categoryId: form.get('categoryId'),
        moq: Number(form.get('moq')),
        price: price || undefined,
        directPurchaseThreshold: threshold ? Number(threshold) : undefined,
        leadTimeDays: Number(form.get('lead')),
        material: form.get('material'),
      });
      setMessage('Product listed.');
      products.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not list the product.');
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold">Products</h1>
      {message && <p className="mt-2 text-sm">{message}</p>}
      <p className="mt-2 max-w-xl text-sm text-muted">Leave the price empty for quote-only. Leave the direct-purchase limit empty and the product stays quote-only even if a price is shown.</p>
      <PanelState loading={products.loading} error={products.error} empty={false}>
        <ul className="mt-4 space-y-2 text-sm">
          {products.data?.map((product) => <li key={product.id}>{product.name} · MOQ {product.moq} · {product.price ? formatQAR(product.price) : 'Quote only'}</li>)}
          {products.data?.length === 0 && <li className="text-muted">No products yet.</li>}
        </ul>
      </PanelState>
      <form onSubmit={create} className="mt-6 grid max-w-xl gap-3">
        <label htmlFor="name">Name</label>
        <input id="name" name="name" required />
        <label htmlFor="nameAr">Arabic name</label>
        <input id="nameAr" name="nameAr" />
        <label htmlFor="description">Description</label>
        <textarea id="description" name="description" required rows={3} />
        <label htmlFor="categoryId">Category</label>
        <select id="categoryId" name="categoryId">{categories.map((category) => <option key={category.slug} value={category.id}>{category.name}</option>)}</select>
        <label htmlFor="moq">MOQ</label>
        <input id="moq" name="moq" type="number" min={1} required />
        <label htmlFor="price">Price QAR (blank = quote only)</label>
        <input id="price" name="price" />
        <label htmlFor="threshold">Direct purchase limit</label>
        <input id="threshold" name="threshold" type="number" />
        <label htmlFor="lead">Lead time days</label>
        <input id="lead" name="lead" type="number" defaultValue={7} />
        <label htmlFor="material">Material</label>
        <input id="material" name="material" />
        <button className="btn btn-ink" type="submit">List product</button>
      </form>
    </div>
  );
}
