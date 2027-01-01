import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PreviewApp } from '@/ui-preview/preview-app';
import '@/ui-preview/ui-preview.css';

export function generateMetadata(): Metadata {
  if (process.env.NODE_ENV === 'production') return {};
  return { title: 'UI prototype — Sayva Studio', robots: { index: false, follow: false } };
}

/**
 * The visual prototype's only entry point.
 *
 * It exists in development alone. A production build answers this URL with the
 * same 404 it gave before the prototype existed, so no author can reach a
 * screen whose actions do nothing.
 *
 * To remove the prototype, delete this route folder and `src/ui-preview`.
 */
export default function UiPreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <Suspense>
      <PreviewApp />
    </Suspense>
  );
}
