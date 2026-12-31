import {PageLink} from '../components/PageLink';

export function NotFoundPage() {
  return (
    <div className="page">
      <section className="sheet">
        <h1 className="doc-title">Page not found</h1>
        <p className="mb-8 font-body text-lg">
          There is nothing at this address.
        </p>
        <PageLink to="/" className="btn btn-primary">
          Back to writing
        </PageLink>
      </section>
    </div>
  );
}
