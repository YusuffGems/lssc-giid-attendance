import React from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { CandidateReportRow } from '../types/attendance';
import { aggregateTotals } from '../utils/stats';

const COLORS = ['#0d9488', '#e11d48', '#f59e0b'];

export const AnalyticsCharts: React.FC<{ rows: CandidateReportRow[] }> = ({ rows }) => {
  const totals = aggregateTotals(rows);
  const pieData = [
    { name: 'Present', value: totals.present },
    { name: 'Absent', value: totals.absent },
    { name: 'Leave', value: totals.leave }
  ].filter((d) => d.value > 0);

  const barData = rows.map((r) => ({
    name: r.candidate.name.length > 13 ? r.candidate.name.slice(0, 11) + '…' : r.candidate.name,
    Present: r.stats.present,
    Absent: r.stats.absent,
    Leave: r.stats.leave
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3">Pie Chart – Attendance Distribution</h3>
        {pieData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-sm text-slate-400">No attendance marked yet.</div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={46} outerRadius={84} label>
                  {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3">Bar Diagram – Candidate Breakdown</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 8, right: 10, left: -16, bottom: 28 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend verticalAlign="top" height={28} />
              <Bar dataKey="Present" fill="#0d9488" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Absent" fill="#e11d48" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Leave" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
