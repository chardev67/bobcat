import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Cargando...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-600">
      <Loader2 className="w-7 h-7 animate-spin text-amber-600" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}
