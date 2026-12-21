import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p>Check the link, or start again from home.</p>
      <Link to="/" className="btn">
        Back to home
      </Link>
    </div>
  );
}
