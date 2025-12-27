import { Activity } from 'lucide-react';

export function Header() {
  return (
    <div className="bg-white border-b border-slate-200 px-6 py-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-900 flex items-center justify-center">
            <Activity className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Digital Body Language Translator
            </h1>
            <p className="text-sm text-slate-600">
              Making text communication human again through behavioral context
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
