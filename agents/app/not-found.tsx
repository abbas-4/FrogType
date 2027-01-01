import Link from 'next/link';
import { PRODUCT_URL } from '@/lib/site';

export default function NotFound() {
  return (
    <div className="max-w-xl py-16">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="mt-4 text-sub">
        This page is not part of the FrogType knowledge base. Start from the <Link href="/" className="text-brand underline">overview</Link>, or go to{' '}
        <a href={PRODUCT_URL} className="text-brand underline">www.frogtype.me</a> to practise typing.
      </p>
    </div>
  );
}
