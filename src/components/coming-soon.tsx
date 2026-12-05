import { Ico } from '../lib/ui/icons';
import { PageHead } from '../lib/ui/primitives';

/** Temporary placeholder for pages being rebuilt with the prototype design. */
export function ComingSoon({ title, desc }: { title: string; desc: string }) {
  return (
    <>
      <PageHead title={title} desc={desc} />
      <section className="card pad">
        <div className="empty">
          <Ico name="spark" />
          <p>Cette page est en cours de reconstruction au design Haven. Elle arrive très bientôt.</p>
        </div>
      </section>
    </>
  );
}
