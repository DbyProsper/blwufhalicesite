import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="page-header not-found">
      <div className="wrap">
        <span className="pill">
          <span className="dot" aria-hidden="true" />
          404
        </span>
        <h1 className="display display-sm">
          This page wandered off<span className="hl">.</span>
        </h1>
        <p className="lead">It may have moved, or it isn&apos;t published yet.</p>
        <div className="btn-row">
          <Link href="/" className="btn btn-gold">
            Back home
          </Link>
          <Link href="/gatherings" className="btn btn-ghost">
            See gatherings
          </Link>
        </div>
      </div>
    </section>
  );
}
