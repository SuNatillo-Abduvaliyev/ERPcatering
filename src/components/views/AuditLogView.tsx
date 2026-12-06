import React, { useState } from 'react';
import { AuditLog, UserRole } from '../../types';
import { Search } from 'lucide-react';

interface AuditLogViewProps {
  logs: AuditLog[];
  currentRole: UserRole;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ logs }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string>('all');

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.performed_by_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.idempotency_key && log.idempotency_key.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesModule = moduleFilter === 'all' || log.module === moduleFilter;
    return matchesSearch && matchesModule;
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Audit Jurnali
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Tizimdagi barcha buyurtma, ombor va kassa harakatlari tarixi
          </p>
        </div>

        <div className="text-xs font-mono text-slate-500 bg-white border border-slate-200 px-3 py-1.5 rounded-lg self-start sm:self-auto">
          Yozuvlar: <strong className="text-slate-900 tabular-nums">{logs.length} ta</strong>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 border border-slate-200 rounded-xl">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Xodim yoki amal bo‘yicha qidirish..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 min-h-[40px] text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900 text-slate-900"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'Barchasi' },
            { id: 'orders', label: 'Buyurtmalar' },
            { id: 'inventory', label: 'Ombor' },
            { id: 'forecast', label: 'Prognoz' },
            { id: 'menu', label: 'Menyu' },
            { id: 'finance', label: 'Moliya' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModuleFilter(m.id)}
              className={`px-3 min-h-[38px] text-xs font-medium rounded-lg whitespace-nowrap transition-colors shrink-0 ${
                moduleFilter === m.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Logs Content */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Hozircha tizimda harakatlar qayd etilmagan.
          </div>
        ) : (
          <>
            {/* Mobile card list */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredLogs.map((log, idx) => (
                <div key={`${log.id}_${idx}`} className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 truncate">{log.action}</span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">{log.timestamp}</span>
                  </div>
                  <div className="text-slate-700 leading-snug">{log.details}</div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{log.performed_by_name}</span>
                    <span className="uppercase font-mono text-[10px]">{log.module}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-medium">
                    <th className="py-3 px-4 font-medium">Vaqt</th>
                    <th className="py-3 px-4 font-medium">Modul</th>
                    <th className="py-3 px-4 font-medium">Amal</th>
                    <th className="py-3 px-4 font-medium">Mas’ul</th>
                    <th className="py-3 px-4 font-medium">Tafsilotlar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log, idx) => (
                    <tr key={`${log.id}_${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-4 uppercase font-mono text-[10px] text-slate-500">
                        {log.module}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <span className="font-mono text-xs">{log.action}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{log.performed_by_name}</div>
                        <div className="text-[10px] text-slate-400 capitalize">{log.performed_by_role}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-md">
                        {log.details}
                        {log.old_value && log.new_value && (
                          <div className="mt-1 text-[11px] font-mono text-slate-500">
                            <span className="line-through text-rose-500">{log.old_value}</span> →{' '}
                            <span className="text-emerald-600 font-semibold">{log.new_value}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
