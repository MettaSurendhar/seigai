import { Link } from "react-router-dom";

/** Placeholder for pages built in later milestones. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p>This page is not built yet.</p>
      <Link to="/" className="btn">
        Back to home
      </Link>
    </div>
  );
}
