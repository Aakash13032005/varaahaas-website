import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500">The record may not exist, or you may not have access to it.</p>
      <Link href="/admin" className="btn btn-primary mt-4">Go to dashboard</Link>
    </div>
  );
}
