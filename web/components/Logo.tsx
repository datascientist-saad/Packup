import Link from 'next/link';

export function Logo({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-[22px] font-semibold tracking-[-0.04em] text-ink">
      <span className="grid h-7 w-7 place-items-center rounded-[7px] bg-orange text-white" aria-hidden>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2 5.2 8 2l6 3.2v5.6L8 14 2 10.8V5.2Z" stroke="white" strokeWidth="1.4" />
          <path d="M2 5.2 8 8.4 14 5.2M8 8.4V14" stroke="white" strokeWidth="1.4" />
        </svg>
      </span>
      packup
    </Link>
  );
}
