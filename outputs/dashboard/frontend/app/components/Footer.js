export default function Footer() {
  return (
    <footer className="w-full bg-black text-slate-300 py-8 px-4 sm:px-8 mt-auto">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <span className="text-lg font-bold text-white">
            Opti<span className="text-blue-500">Route</span>
          </span>
          <p className="text-xs text-slate-400 mt-1">
            Intelligent TSP Heuristic Selector & Real-Time Route Optimization Engine.
          </p>
        </div>

        <p className="text-xs text-slate-500">
          © {new Date().getFullYear()} OptiRoute. All rights reserved.
        </p>
      </div>
    </footer>
  );
}