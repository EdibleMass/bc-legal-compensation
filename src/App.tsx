import React, { useState, useMemo } from 'react';
import { generateData } from './utils/calculations';
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Briefcase, TrendingUp, PiggyBank, Scale, Wallet } from 'lucide-react';

const formatCurrency = (val: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(val);

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-white p-4 rounded-xl shadow-lg border border-slate-200 text-sm min-w-[240px]">
        <p className="font-bold text-slate-800 mb-3 border-b pb-2">Year {label}</p>
        
        <div className="space-y-4">
          <div>
            <p className="font-semibold text-indigo-600 mb-1">Big Law</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600">
              <span>Gross:</span> <span className="text-right">{formatCurrency(data.blGross)}</span>
              <span>Tax:</span> <span className="text-right text-rose-500">-{formatCurrency(data.blTax)}</span>
              <span className="font-medium text-slate-900 pt-1 border-t">Net:</span> <span className="font-medium text-slate-900 text-right pt-1 border-t">{formatCurrency(data.blNet)}</span>
            </div>
          </div>
          
          <div>
            <p className="font-semibold text-sky-600 mb-1">Crown Counsel</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600">
              <span>Gross:</span> <span className="text-right">{formatCurrency(data.crownGross)}</span>
              <span>Pension (8.5%):</span> <span className="text-right text-rose-500">-{formatCurrency(data.crownPensionContrib)}</span>
              <span>Tax:</span> <span className="text-right text-rose-500">-{formatCurrency(data.crownTax)}</span>
              <span className="font-medium text-slate-900 pt-1 border-t">Net:</span> <span className="font-medium text-slate-900 text-right pt-1 border-t">{formatCurrency(data.crownNet)}</span>
            </div>
          </div>

          <div>
            <p className="font-semibold text-emerald-600 mb-1">LSB Counsel</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600">
              <span>Gross:</span> <span className="text-right">{formatCurrency(data.lsbGross)}</span>
              <span>Pension (8.5%):</span> <span className="text-right text-rose-500">-{formatCurrency(data.lsbPensionContrib)}</span>
              <span>Tax:</span> <span className="text-right text-rose-500">-{formatCurrency(data.lsbTax)}</span>
              <span className="font-medium text-slate-900 pt-1 border-t">Net:</span> <span className="font-medium text-slate-900 text-right pt-1 border-t">{formatCurrency(data.lsbNet)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

const LifetimeTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-white p-4 rounded-xl shadow-lg border border-slate-200 text-sm min-w-[240px]">
        <p className="font-bold text-slate-800 mb-3 border-b pb-2">Year {label} Cumulative</p>
        
        <div className="space-y-4">
          <div>
            <p className="font-semibold text-indigo-600 mb-1">Big Law</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600">
              <span>Total Net Pay:</span> <span className="text-right">{formatCurrency(data.totalBlNet)}</span>
              <span>Inv. Growth:</span> <span className="text-right text-emerald-600">+{formatCurrency(data.bigLawPortfolio - data.totalBlSaved)}</span>
              {data.cumulativeSanityTax > 0 && (
                <>
                  <span>Sanity Tax:</span> <span className="text-right text-rose-500">-{formatCurrency(data.cumulativeSanityTax)}</span>
                </>
              )}
              <span className="font-medium text-slate-900 pt-1 border-t">Lifetime Value:</span> <span className="font-medium text-slate-900 text-right pt-1 border-t">{formatCurrency(data.blLifetimeValue)}</span>
            </div>
          </div>
          
          <div>
            <p className="font-semibold text-sky-600 mb-1">Crown Counsel</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600">
              <span>Total Net Pay:</span> <span className="text-right">{formatCurrency(data.totalCrownNet)}</span>
              <span>Pension Value:</span> <span className="text-right text-emerald-600">+{formatCurrency(data.currentCrownPension * 25)}</span>
              <span className="font-medium text-slate-900 pt-1 border-t">Lifetime Value:</span> <span className="font-medium text-slate-900 text-right pt-1 border-t">{formatCurrency(data.crownLifetimeValue)}</span>
            </div>
          </div>

          <div>
            <p className="font-semibold text-emerald-600 mb-1">LSB Counsel</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600">
              <span>Total Net Pay:</span> <span className="text-right">{formatCurrency(data.totalLsbNet)}</span>
              <span>Pension Value:</span> <span className="text-right text-emerald-600">+{formatCurrency(data.currentLsbPension * 25)}</span>
              <span className="font-medium text-slate-900 pt-1 border-t">Lifetime Value:</span> <span className="font-medium text-slate-900 text-right pt-1 border-t">{formatCurrency(data.lsbLifetimeValue)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export default function App() {
  const [years, setYears] = useState(25);
  const [ceiling, setCeiling] = useState('L3');
  const [savingsRate, setSavingsRate] = useState(0.20);
  const [marketReturn, setMarketReturn] = useState(0.05);
  const [partnerTarget, setPartnerTarget] = useState(600000);
  const [partnerYear, setPartnerYear] = useState(9);
  const [sanityTax, setSanityTax] = useState(0);
  const [sanityTaxPercent, setSanityTaxPercent] = useState(0);
  const [sanityTaxType, setSanityTaxType] = useState<'fixed' | 'percentage'>('fixed');

  const results = useMemo(() => {
    return generateData(years, ceiling, savingsRate, marketReturn, partnerTarget, partnerYear, sanityTaxType === 'fixed' ? sanityTax : sanityTaxPercent, sanityTaxType);
  }, [years, ceiling, savingsRate, marketReturn, partnerTarget, partnerYear, sanityTax, sanityTaxPercent, sanityTaxType]);

  const isBigLawWinning = results.finalBigLawPortfolio >= results.crownNestEgg;
  const difference = Math.abs(results.finalBigLawPortfolio - results.crownNestEgg);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans p-4 md:p-8">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Sidebar */}
        <div className="lg:col-span-1 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 h-fit">
          <h1 className="text-xl font-semibold mb-8 flex items-center gap-2 text-slate-800">
            <Scale className="w-6 h-6 text-indigo-600" />
            BC Legal Equalizer
          </h1>
          
          <div className="space-y-8">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-3">
                Years to Retirement: <span className="text-indigo-600 font-semibold">{years}</span>
              </label>
              <input type="range" min="10" max="35" value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full accent-indigo-600" />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-3">Public Sector Ceiling</label>
              <select value={ceiling} onChange={(e) => setCeiling(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-lg bg-slate-50 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-sm">
                <option value="L2">Level 2 (Senior Counsel)</option>
                <option value="L3">Level 3 (Merit/Step 7)</option>
                <option value="L3B">Level 3B (LSB Only)</option>
                <option value="L4">Level 4 (Merit/Step 6)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-3">
                Big Law Savings Rate: <span className="text-indigo-600 font-semibold">{(savingsRate * 100).toFixed(0)}%</span>
              </label>
              <input type="range" min="0.05" max="0.5" step="0.01" value={savingsRate} onChange={(e) => setSavingsRate(Number(e.target.value))} className="w-full accent-indigo-600" />
              <p className="text-xs text-slate-500 mt-1">Percentage of net income invested annually.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-3">
                Expected Market Return: <span className="text-indigo-600 font-semibold">{(marketReturn * 100).toFixed(1)}%</span>
              </label>
              <input type="range" min="0.01" max="0.12" step="0.005" value={marketReturn} onChange={(e) => setMarketReturn(Number(e.target.value))} className="w-full accent-indigo-600" />
              <p className="text-xs text-slate-500 mt-1">Post-inflation real return.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-3">
                Year Made Partner: <span className="text-indigo-600 font-semibold">Year {partnerYear}</span>
              </label>
              <input type="range" min="5" max="15" step="1" value={partnerYear} onChange={(e) => setPartnerYear(Number(e.target.value))} className="w-full accent-indigo-600" />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-3">Big Law Partner Target (Year {partnerYear}+)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                <input type="number" step="25000" value={partnerTarget} onChange={(e) => setPartnerTarget(Number(e.target.value))} className="w-full pl-8 p-2.5 border border-slate-300 rounded-lg bg-slate-50 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-sm" />
              </div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="lg:col-span-3 space-y-8">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center gap-2 text-slate-500 mb-4">
                <Briefcase className="w-5 h-5" />
                <h3 className="text-xs font-bold uppercase tracking-wider">Crown Pension</h3>
              </div>
              <div>
                <p className="text-3xl font-light text-slate-900 tracking-tight">{formatCurrency(results.crownPension)}<span className="text-base text-slate-400 font-normal">/yr</span></p>
                <p className="text-xs text-slate-500 mt-1">Guaranteed for life</p>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center gap-2 text-indigo-500 mb-4">
                <Wallet className="w-5 h-5" />
                <h3 className="text-xs font-bold uppercase tracking-wider">Big Law Payout</h3>
              </div>
              <div>
                <p className="text-3xl font-light text-indigo-600 tracking-tight">{formatCurrency(results.finalBigLawPortfolio * 0.04)}<span className="text-base text-indigo-400 font-normal">/yr</span></p>
                <p className="text-xs text-slate-500 mt-1">Based on 4% safe withdrawal</p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center gap-2 text-slate-500 mb-4">
                <PiggyBank className="w-5 h-5" />
                <h3 className="text-xs font-bold uppercase tracking-wider">Target Nest Egg</h3>
              </div>
              <div>
                <p className="text-3xl font-light text-slate-900 tracking-tight">{formatCurrency(results.crownNestEgg)}</p>
                <p className="text-xs text-slate-500 mt-1">To match Crown pension</p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center gap-2 text-indigo-500 mb-4">
                <TrendingUp className="w-5 h-5" />
                <h3 className="text-xs font-bold uppercase tracking-wider">Big Law Portfolio</h3>
              </div>
              <div>
                <p className="text-3xl font-light text-indigo-600 tracking-tight">{formatCurrency(results.finalBigLawPortfolio)}</p>
                <p className="text-xs text-slate-500 mt-1">Total accumulated wealth</p>
              </div>
            </div>
          </div>

          {/* Equalizer Banner */}
          <div className={`p-6 rounded-2xl shadow-sm border flex items-start gap-4 ${isBigLawWinning ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'}`}>
            <div className={`p-2 rounded-full mt-0.5 ${isBigLawWinning ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'}`}>
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold mb-1">
                {isBigLawWinning ? 'Big Law Beats the Pension' : 'Big Law Falls Short'}
              </h2>
              <p className="opacity-90 leading-relaxed text-sm">
                {isBigLawWinning 
                  ? `The Big Law trajectory exceeds the Crown pension equivalent by ${formatCurrency(difference)}.`
                  : `To match the Crown pension, the Big Law lawyer needs an additional ${formatCurrency(difference)} in their portfolio.`}
              </p>
            </div>
          </div>

          {/* Lifetime Summary Table */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 overflow-x-auto">
            <h3 className="text-base font-semibold mb-4 text-slate-800">Lifetime Financial Summary (Assumes 25-Year Retirement)</h3>
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold rounded-tl-lg">Career Path</th>
                  <th className="px-4 py-3 font-semibold">Total Net Take-Home</th>
                  <th className="px-4 py-3 font-semibold">Retirement Value (25 Yrs / Portfolio)</th>
                  <th className="px-4 py-3 font-semibold rounded-tr-lg">Total Lifetime Value*</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-indigo-600">Big Law</td>
                  <td className="px-4 py-3">{formatCurrency(results.totalBlNet)}</td>
                  <td className="px-4 py-3">{formatCurrency(results.finalBigLawPortfolio)}</td>
                  <td className="px-4 py-3 font-semibold">{formatCurrency(results.finalBlLifetimeValue)}</td>
                </tr>
                <tr className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-sky-600">Crown Counsel</td>
                  <td className="px-4 py-3">{formatCurrency(results.totalCrownNet)}</td>
                  <td className="px-4 py-3">{formatCurrency(results.crownLifetimePension)}</td>
                  <td className="px-4 py-3 font-semibold">{formatCurrency(results.totalCrownNet + results.crownLifetimePension)}</td>
                </tr>
                <tr className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-emerald-600">LSB Counsel</td>
                  <td className="px-4 py-3">{formatCurrency(results.totalLsbNet)}</td>
                  <td className="px-4 py-3">{formatCurrency(results.lsbLifetimePension)}</td>
                  <td className="px-4 py-3 font-semibold">{formatCurrency(results.totalLsbNet + results.lsbLifetimePension)}</td>
                </tr>
              </tbody>
            </table>
            <p className="text-xs text-slate-400 mt-3">*Big Law Total Lifetime Value = Total Net Take-Home + Investment Growth (Portfolio minus Contributions){(sanityTax > 0 || sanityTaxPercent > 0) ? ' - Sanity Tax' : ''}. This prevents double-counting the saved principal.</p>
            
            {/* Sanity Tax Input */}
            <div className="mt-5 p-5 bg-slate-50 rounded-xl border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-4 gap-3">
                <label className="block text-sm font-medium text-slate-800">
                  Big Law "Sanity Tax" (Deduction for stress/hours)
                </label>
                <div className="flex bg-slate-200 p-1 rounded-lg self-start sm:self-auto">
                  <button 
                    onClick={() => setSanityTaxType('fixed')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${sanityTaxType === 'fixed' ? 'bg-white shadow-sm text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    Fixed $
                  </button>
                  <button 
                    onClick={() => setSanityTaxType('percentage')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${sanityTaxType === 'percentage' ? 'bg-white shadow-sm text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    % of Gross Pay
                  </button>
                </div>
              </div>
              
              {sanityTaxType === 'fixed' ? (
                <div className="flex items-center gap-4">
                  <input 
                    type="range" 
                    min="0" 
                    max="100000" 
                    step="5000" 
                    value={sanityTax} 
                    onChange={(e) => setSanityTax(Number(e.target.value))} 
                    className="flex-1 accent-indigo-600" 
                  />
                  <span className="font-semibold text-indigo-600 min-w-[80px] text-right">
                    {formatCurrency(sanityTax)}/yr
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <input 
                    type="range" 
                    min="0" 
                    max="50" 
                    step="1" 
                    value={sanityTaxPercent} 
                    onChange={(e) => setSanityTaxPercent(Number(e.target.value))} 
                    className="flex-1 accent-indigo-600" 
                  />
                  <span className="font-semibold text-indigo-600 min-w-[80px] text-right">
                    {sanityTaxPercent}%/yr
                  </span>
                </div>
              )}
              <p className="text-xs text-slate-500 mt-3">
                This conceptual amount is subtracted from Big Law's Lifetime Value to account for the personal cost of longer hours and higher stress. Total lifetime deduction: <span className="font-medium text-rose-500">-{formatCurrency(results.totalSanityTax)}</span>.
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col xl:col-span-2">
              <h3 className="text-base font-semibold mb-6 text-slate-800">Cumulative Lifetime Value Trajectory</h3>
              <div className="flex-1 min-h-[350px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={results.data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="year" tick={{fontSize: 12, fill: '#64748b'}} tickLine={false} axisLine={false} dy={10} />
                    <YAxis tickFormatter={(val) => `$${(val/1000000).toFixed(1)}M`} tick={{fontSize: 12, fill: '#64748b'}} tickLine={false} axisLine={false} dx={-10} />
                    <Tooltip 
                      content={<LifetimeTooltip />}
                      cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '12px' }} iconType="circle" />
                    <Line type="monotone" dataKey="blLifetimeValue" name="Big Law" stroke="#4f46e5" strokeWidth={2.5} dot={false} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="crownLifetimeValue" name="Crown Counsel" stroke="#0ea5e9" strokeWidth={2.5} dot={false} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="lsbLifetimeValue" name="LSB Counsel" stroke="#10b981" strokeWidth={2.5} dot={false} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
              <h3 className="text-base font-semibold mb-6 text-slate-800">Net Take-Home Trajectory</h3>
              <div className="flex-1 min-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={results.data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="year" tick={{fontSize: 12, fill: '#64748b'}} tickLine={false} axisLine={false} dy={10} />
                    <YAxis tickFormatter={(val) => `$${val/1000}k`} tick={{fontSize: 12, fill: '#64748b'}} tickLine={false} axisLine={false} dx={-10} />
                    <Tooltip 
                      content={<CustomTooltip />}
                      cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '12px' }} iconType="circle" />
                    <Line type="monotone" dataKey="blNet" name="Big Law" stroke="#4f46e5" strokeWidth={2.5} dot={false} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="crownNet" name="Crown Counsel" stroke="#0ea5e9" strokeWidth={2.5} dot={false} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="lsbNet" name="LSB Counsel" stroke="#10b981" strokeWidth={2.5} dot={false} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
              <h3 className="text-base font-semibold mb-6 text-slate-800">Wealth Accumulation vs. Pension Target</h3>
              <div className="flex-1 min-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={results.data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="year" tick={{fontSize: 12, fill: '#64748b'}} tickLine={false} axisLine={false} dy={10} />
                    <YAxis tickFormatter={(val) => `$${(val/1000000).toFixed(1)}M`} tick={{fontSize: 12, fill: '#64748b'}} tickLine={false} axisLine={false} dx={-10} />
                    <Tooltip 
                      formatter={(val: number) => formatCurrency(val)} 
                      labelFormatter={(label) => `Year ${label}`}
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    />
                    <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '12px' }} iconType="circle" />
                    <Area type="monotone" dataKey="bigLawPortfolio" name="Big Law Portfolio" fill="#4f46e5" stroke="#4f46e5" fillOpacity={0.1} strokeWidth={2.5} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="crownNestEggTarget" name="Pension Target" stroke="#ef4444" strokeWidth={2} strokeDasharray="5 5" dot={false} activeDot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
