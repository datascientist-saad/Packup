'use client';

import { FormEvent, useState } from 'react';
import { post } from '@/lib/api';

export default function ContactPage() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await post('/contact', { name: form.get('name'), email: form.get('email'), company: form.get('company'), message: form.get('message') });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send.');
    }
  }
  if (done) return <div className="container-page py-16"><h1 className="text-4xl font-semibold">Message received.</h1></div>;
  return (
    <div className="container-page max-w-xl py-14">
      <h1 className="text-4xl font-semibold">Contact</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-3">
        <label htmlFor="name">Name</label>
        <input id="name" name="name" required />
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required />
        <label htmlFor="company">Company</label>
        <input id="company" name="company" />
        <label htmlFor="message">Message</label>
        <textarea id="message" name="message" rows={5} required />
        {error && <p role="alert">{error}</p>}
        <button className="btn btn-ink" type="submit">Send</button>
      </form>
    </div>
  );
}
