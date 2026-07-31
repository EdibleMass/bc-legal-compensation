import { useMemo, useState, type ReactNode } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Briefcase, Info, PiggyBank, Scale, TrendingUp, Wallet } from 'lucide-react';
import { runModel, type ModelInputs } from './utils/calculations';
import { AVAILABLE_LEVELS, EFFECTIVE_DATES, LEVEL_LABELS, type Level } from './data/salaryGrids';
import { TAX_YEAR } from './utils/tax';
import { ACCRUAL_RATE, MAX_PENSIONABLE_SERVICE } from './utils/pension';

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
    maximumFractionDigits: 0,
  }).format(val);

const COLORS = {
  bigLaw: '#4f46e5',
  bigLawAlt: '#a5b4fc',
  crown: '#0ea5e9',
  legal: '#10b981',
};

interface SliderProps {
  label: string;
  value: string;
  min: number;
  max: number;
  step?: number;
  current: number;
  onChange: (v: number) => void;
  hint?: string;
}

function Slider({ label, value, min, max, step = 1, current, onChange, hint }: SliderProps) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-3">
        {label}: <span className="text-indigo-600 font-semibold">{value}</span>
      </label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={current}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-indigo-600"
      />
      {hint ? <p className="text-xs text-slate-500 mt-1">{hint}</p> : null}
    </div>
  );
}

interface LevelSelectProps {
  label: string;
  value: Level;
  onChange: (v: Level) => void;
  hint: string;
}

function LevelSelect({ label, value, onChange, hint }: LevelSelectProps) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-3">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Level)}
        className="w-full p-2.5 border border-slate-300 rounded-lg bg-slate-50 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-sm"
      >
        {AVAILABLE_LEVELS.map((level) => (
          <option key={level} value={level}>
            {LEVEL_LABELS[level]}
          </option>
        ))}
      </select>
      <p className="text-xs text-slate-500 mt-1">{hint}</p>
    </div>
  );
}

interface KpiProps {
  icon: ReactNode;
  title: string;
  value: string;
  caption: string;
  accent?: boolean;
}

function Kpi({ icon, title, value, caption, accent = false }: KpiProps) {
  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
      <div
        className={`flex items-center gap-2 mb-4 ${accent ? 'text-indigo-500' : 'text-slate-500'}`}
      >
        {icon}
        <h3 className="text-xs font-bold uppercase tracking-wider">{title}</h3>
      </div>
      <div>
        <p
          className={`text-3xl font-light tracking-tight ${
            accent ? 'text-indigo-600' : 'text-slate-900'
          }`}
        >
          {value}
        </p>
        <p className="text-xs text-slate-500 mt-1">{caption}</p>
      </div>
    </div>
  );
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: Record<string, number> }>;
  label?: string | number;
}

function NetPayTooltip({ active, payload, label }: ChartTooltipProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;

  const block = (
    title: string,
    colour: string,
    gross: number,
    tax: number,
    cppEi: number,
    net: number,
    pension?: number,
  ) => (
    <div>
      <p className="font-semibold mb-1" style={{ color: colour }}>
        {title}
      </p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600">
        <span>Gross:</span>
        <span className="text-right">{formatCurrency(gross)}</span>
        {pension !== undefined && (
          <>
            <span>Pension (8.5%):</span>
            <span className="text-right text-rose-500">-{formatCurrency(pension)}</span>
          </>
        )}
        <span>CPP + EI:</span>
        <span className="text-right text-rose-500">-{formatCurrency(cppEi)}</span>
        <span>Tax:</span>
        <span className="text-right text-rose-500">-{formatCurrency(tax)}</span>
        <span className="font-medium text-slate-900 pt-1 border-t">Net:</span>
        <span className="font-medium text-slate-900 text-right pt-1 border-t">
          {formatCurrency(net)}
        </span>
      </div>
    </div>
  );

  return (
    <div className="bg-white p-4 rounded-xl shadow-lg border border-slate-200 text-sm min-w-[250px]">
      <p className="font-bold text-slate-800 mb-3 border-b pb-2">Year {label}</p>
      <div className="space-y-4">
        {block(
          'Big Law (partner track)',
          COLORS.bigLaw,
          row.partnerGross,
          row.partnerTax,
          row.partnerCppEi,
          row.partnerNet,
        )}
        {block(
          'Crown Counsel',
          COLORS.crown,
          row.crownGross,
          row.crownTax,
          row.crownCppEi,
          row.crownNet,
          row.crownPensionContrib,
        )}
        {block(
          'Legal Counsel (LSB)',
          COLORS.legal,
          row.legalGross,
          row.legalTax,
          row.legalCppEi,
          row.legalNet,
          row.legalPensionContrib,
        )}
      </div>
    </div>
  );
}

const chartTooltipStyle = {
  borderRadius: '8px',
  border: 'none',
  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
};

const axisTick = { fontSize: 12, fill: '#64748b' };
const legendStyle = { paddingTop: '20px', fontSize: '12px' };

export default function App() {
  const [years, setYears] = useState(25);
  const [startAge, setStartAge] = useState(27);
  const [crownCeiling, setCrownCeiling] = useState<Level>('L3');
  const [legalCeiling, setLegalCeiling] = useState<Level>('L3');
  // Defaults differ deliberately: the public paths already have 8.5% of gross
  // going into the pension before any voluntary saving happens.
  const [publicSavingsRate, setPublicSavingsRate] = useState(0.1);
  const [bigLawSavingsRate, setBigLawSavingsRate] = useState(0.2);
  const [marketReturn, setMarketReturn] = useState(0.05);
  const [taxableDrag, setTaxableDrag] = useState(0.25);
  const [partnerTarget, setPartnerTarget] = useState(600000);
  const [partnerYear, setPartnerYear] = useState(9);
  const [partnerProbability, setPartnerProbability] = useState(0.5);
  const [indexationShare, setIndexationShare] = useState(1);
  const [inflationRate, setInflationRate] = useState(0.02);
  const [sanityTax, setSanityTax] = useState(0);
  const [sanityTaxPercent, setSanityTaxPercent] = useState(0);
  const [sanityTaxType, setSanityTaxType] = useState<'fixed' | 'percentage'>('fixed');

  const results = useMemo(() => {
    const inputs: ModelInputs = {
      years,
      crownCeiling,
      legalCeiling,
      publicSavingsRate,
      bigLawSavingsRate,
      marketReturn,
      taxableDrag,
      partnerTarget,
      partnerYear,
      partnerProbability,
      startAge,
      indexationShare,
      inflationRate,
      retirementYears: 25,
      sanityTaxAmount: sanityTaxType === 'fixed' ? sanityTax : sanityTaxPercent,
      sanityTaxType,
    };
    return runModel(inputs);
  }, [
    years,
    crownCeiling,
    legalCeiling,
    publicSavingsRate,
    bigLawSavingsRate,
    marketReturn,
    taxableDrag,
    partnerTarget,
    partnerYear,
    partnerProbability,
    startAge,
    indexationShare,
    inflationRate,
    sanityTax,
    sanityTaxPercent,
    sanityTaxType,
  ]);

  const { crown, legal, bigLawPartner, bigLawNoPartner, bigLawExpected } = results;

  // The headline compares like with like: after-tax retirement income. The old
  // banner tested a pre-tax portfolio against a pre-tax nest-egg target while
  // the table below it compared cumulative gross earnings, so the two could
  // disagree on the same screen.
  const expectedIncome = bigLawExpected.afterTaxIncome;
  const crownIncome = crown.retirement.afterTaxIncome;
  const bigLawAhead = expectedIncome >= crownIncome;
  const incomeGap = Math.abs(expectedIncome - crownIncome);
  const capitalGap = incomeGap / 0.04;

  const sanityTaxActive = sanityTax > 0 || sanityTaxPercent > 0;
  const crownReduction = 1 - (crown.pension?.earlyReductionFactor ?? 1);

  const scenarios = [
    {
      label: `Big Law - makes partner in year ${partnerYear}`,
      income: bigLawPartner.retirement.afterTaxIncome,
      portfolio: bigLawPartner.retirement.portfolio,
      earnings: bigLawPartner.totalNetCash,
      colour: COLORS.bigLaw,
      emphasis: false,
    },
    {
      label: 'Big Law - never makes partner',
      income: bigLawNoPartner.retirement.afterTaxIncome,
      portfolio: bigLawNoPartner.retirement.portfolio,
      earnings: bigLawNoPartner.totalNetCash,
      colour: COLORS.bigLawAlt,
      emphasis: false,
    },
    {
      label: `Big Law - expected at P(partner) = ${(partnerProbability * 100).toFixed(0)}%`,
      income: bigLawExpected.afterTaxIncome,
      portfolio: bigLawExpected.portfolio,
      earnings: bigLawExpected.totalNetCash,
      colour: COLORS.bigLaw,
      emphasis: true,
    },
    {
      label: 'Crown Counsel',
      income: crown.retirement.afterTaxIncome,
      portfolio: crown.retirement.portfolio,
      earnings: crown.totalNetCash,
      colour: COLORS.crown,
      emphasis: false,
    },
    {
      label: 'Legal Counsel (LSB)',
      income: legal.retirement.afterTaxIncome,
      portfolio: legal.retirement.portfolio,
      earnings: legal.totalNetCash,
      colour: COLORS.legal,
      emphasis: false,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold flex items-center gap-2 text-slate-900">
            <Scale className="w-7 h-7 text-indigo-600" />
            BC Legal Compensation Equalizer
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-4xl leading-relaxed">
            Every figure on this page is in <strong>constant {TAX_YEAR} dollars</strong>. The salary
            grids are flat because they are stated in today&rsquo;s money, and the market return
            input is a <strong>real, post-inflation</strong> return. Nothing here is a nominal
            projection.
          </p>
          <p className="text-xs text-slate-500 mt-2 max-w-4xl leading-relaxed">
            Crown counsel grid effective {EFFECTIVE_DATES.crown} &middot; legal counsel grid
            effective {EFFECTIVE_DATES.legal} (including the 7% biweekly add to pay) &middot; tax,
            CPP, EI and contribution limits for {TAX_YEAR}. These grids are bargained and move, so
            flat-in-real-terms is itself a live assumption.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          <div className="lg:col-span-1 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 h-fit space-y-7">
            <Slider
              label="Years to retirement"
              value={`${years}`}
              min={10}
              max={35}
              current={years}
              onChange={setYears}
              hint={`Retiring at age ${results.retirementAge}. Pensionable service is capped at ${MAX_PENSIONABLE_SERVICE} years.`}
            />

            <Slider
              label="Age at call"
              value={`${startAge}`}
              min={24}
              max={40}
              current={startAge}
              onChange={setStartAge}
              hint="Drives retirement age, which drives the early-retirement reduction."
            />

            <div className="pt-2 border-t border-slate-100 space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Public sector ceilings
              </p>
              <LevelSelect
                label="Crown counsel ceiling"
                value={crownCeiling}
                onChange={setCrownCeiling}
                hint="Set independently, so you can ask &ldquo;Crown capped at L2 vs LSB reaching L4&rdquo;."
              />
              <LevelSelect
                label="Legal counsel ceiling"
                value={legalCeiling}
                onChange={setLegalCeiling}
                hint="Both employers publish all five levels, including 3B."
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Partnership
              </p>
              <Slider
                label="Probability of making partner"
                value={`${(partnerProbability * 100).toFixed(0)}%`}
                min={0}
                max={1}
                step={0.05}
                current={partnerProbability}
                onChange={setPartnerProbability}
                hint="At 100% the tool answers &ldquo;what if I definitely make partner&rdquo;, which is not the question anyone facing this decision is asking."
              />
              <Slider
                label="Year made partner"
                value={`Year ${partnerYear}`}
                min={5}
                max={15}
                current={partnerYear}
                onChange={setPartnerYear}
              />
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-3">
                  Partner target (year {partnerYear}+)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                  <input
                    type="number"
                    step="25000"
                    value={partnerTarget}
                    onChange={(e) => setPartnerTarget(Number(e.target.value))}
                    className="w-full pl-8 p-2.5 border border-slate-300 rounded-lg bg-slate-50 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Savings</p>
              <Slider
                label="Public sector savings rate"
                value={`${(publicSavingsRate * 100).toFixed(0)}%`}
                min={0}
                max={0.5}
                step={0.01}
                current={publicSavingsRate}
                onChange={setPublicSavingsRate}
                hint={`Voluntary, on top of the 8.5% pension contribution. Crown and LSB share this rate: both are PSPP members on identical terms. Total for Crown including the pension: ${(
                  crown.effectiveSavingsRateOfGross * 100
                ).toFixed(1)}% of gross.`}
              />
              <Slider
                label="Big Law savings rate"
                value={`${(bigLawSavingsRate * 100).toFixed(0)}%`}
                min={0}
                max={0.5}
                step={0.01}
                current={bigLawSavingsRate}
                onChange={setBigLawSavingsRate}
                hint={`No pension behind it, so all retirement saving is voluntary. Total on the partner track: ${(
                  bigLawPartner.effectiveSavingsRateOfGross * 100
                ).toFixed(1)}% of gross.`}
              />
              <Slider
                label="Real market return"
                value={`${(marketReturn * 100).toFixed(1)}%`}
                min={0.01}
                max={0.12}
                step={0.005}
                current={marketReturn}
                onChange={setMarketReturn}
                hint="Post-inflation."
              />
              <Slider
                label="Tax drag on non-registered growth"
                value={`${(taxableDrag * 100).toFixed(0)}%`}
                min={0}
                max={0.5}
                step={0.05}
                current={taxableDrag}
                onChange={setTaxableDrag}
                hint="Share of annual return lost to tax outside an RRSP or TFSA."
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Pension</p>
              <Slider
                label="Pension indexation"
                value={`${(indexationShare * 100).toFixed(0)}% of CPI`}
                min={0}
                max={1}
                step={0.05}
                current={indexationShare}
                onChange={setIndexationShare}
                hint="The base pension is guaranteed for life; indexation is not. It is paid only to the extent the inflation adjustment account can fund it."
              />
              <Slider
                label="Assumed inflation"
                value={`${(inflationRate * 100).toFixed(1)}%`}
                min={0}
                max={0.05}
                step={0.005}
                current={inflationRate}
                onChange={setInflationRate}
                hint="Used only to erode a partially indexed pension in real terms."
              />
            </div>
          </div>

          <div className="lg:col-span-3 space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <Kpi
                icon={<Briefcase className="w-5 h-5" />}
                title="Crown pension"
                value={`${formatCurrency(crown.pension?.annualAtRetirement ?? 0)}/yr`}
                caption={`Base guaranteed for life, indexation conditional. ${
                  crownReduction > 0.001
                    ? `Includes a ${(crownReduction * 100).toFixed(0)}% early-retirement reduction.`
                    : 'No early-retirement reduction.'
                }${
                  (crown.pension?.deferralYears ?? 0) > 0
                    ? ` Deferred to age ${crown.pension?.commencementAge}: PSPP cannot start before 55.`
                    : ''
                }`}
              />
              <Kpi
                icon={<PiggyBank className="w-5 h-5" />}
                title="Crown after-tax income"
                value={`${formatCurrency(crownIncome)}/yr`}
                caption="Pension plus 4% of savings, after tax."
              />
              <Kpi
                icon={<Wallet className="w-5 h-5" />}
                title="Big Law after-tax income"
                value={`${formatCurrency(expectedIncome)}/yr`}
                caption={`Expected at P(partner) = ${(partnerProbability * 100).toFixed(0)}%.`}
                accent
              />
              <Kpi
                icon={<TrendingUp className="w-5 h-5" />}
                title="Big Law portfolio"
                value={formatCurrency(bigLawExpected.portfolio)}
                caption={`Partner ${formatCurrency(
                  bigLawPartner.retirement.portfolio,
                )}, never partner ${formatCurrency(bigLawNoPartner.retirement.portfolio)}.`}
                accent
              />
            </div>

            <div
              className={`p-6 rounded-2xl shadow-sm border flex items-start gap-4 ${
                bigLawAhead
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div
                className={`p-2 rounded-full mt-0.5 ${
                  bigLawAhead ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'
                }`}
              >
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold mb-1">
                  {bigLawAhead ? 'Big Law comes out ahead' : 'Big Law falls short'}
                </h2>
                <p className="opacity-90 leading-relaxed text-sm">
                  On expected after-tax retirement income, Big Law{' '}
                  {bigLawAhead ? 'beats' : 'trails'} Crown Counsel by{' '}
                  <strong>{formatCurrency(incomeGap)}/yr</strong> &mdash; about{' '}
                  {formatCurrency(capitalGap)} of capital at a 4% withdrawal rate, weighted at{' '}
                  {(partnerProbability * 100).toFixed(0)}% odds of partnership.
                </p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 overflow-x-auto">
              <h3 className="text-base font-semibold mb-1 text-slate-800">
                Retirement outcome by scenario
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                After-tax retirement income is the comparable number: it is the only basis on which
                a defined-benefit pension, an RRSP and a TFSA can be set side by side.
              </p>
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold rounded-tl-lg">Scenario</th>
                    <th className="px-4 py-3 font-semibold">After-tax retirement income</th>
                    <th className="px-4 py-3 font-semibold">Portfolio at retirement</th>
                    <th className="px-4 py-3 font-semibold rounded-tr-lg">
                      Cumulative after-tax earnings
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scenarios.map((s) => (
                    <tr
                      key={s.label}
                      className={`hover:bg-slate-50 transition-colors ${
                        s.emphasis ? 'bg-indigo-50/40' : ''
                      }`}
                    >
                      <td className="px-4 py-3 font-medium" style={{ color: s.colour }}>
                        {s.label}
                      </td>
                      <td className="px-4 py-3 font-semibold">{formatCurrency(s.income)}/yr</td>
                      <td className="px-4 py-3">{formatCurrency(s.portfolio)}</td>
                      <td className="px-4 py-3 text-slate-500">{formatCurrency(s.earnings)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-slate-400 mt-3 flex gap-2 items-start">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  Cumulative after-tax earnings is money that was <em>earned</em>, most of which was
                  spent rather than held. It is context, not the verdict: totalling lifetime income
                  hands the win to the higher earner almost by construction.
                </span>
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-4 gap-3">
                <label className="block text-sm font-medium text-slate-800">
                  Big Law &ldquo;sanity tax&rdquo; (deduction for stress and hours)
                </label>
                <div className="flex bg-slate-200 p-1 rounded-lg self-start sm:self-auto">
                  <button
                    onClick={() => setSanityTaxType('fixed')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                      sanityTaxType === 'fixed'
                        ? 'bg-white shadow-sm text-slate-800'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Fixed $
                  </button>
                  <button
                    onClick={() => setSanityTaxType('percentage')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                      sanityTaxType === 'percentage'
                        ? 'bg-white shadow-sm text-slate-800'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    % of gross pay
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
                  <span className="font-semibold text-indigo-600 min-w-[90px] text-right">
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
                  <span className="font-semibold text-indigo-600 min-w-[90px] text-right">
                    {sanityTaxPercent}%/yr
                  </span>
                </div>
              )}

              <p className="text-xs text-slate-500 mt-3">
                This is priced as a <strong>delta</strong> &mdash; the extra hours and stress of Big
                Law <em>relative to</em> the public-sector paths &mdash; which is why it applies to
                Big Law only rather than to all three. Expected lifetime deduction:{' '}
                <span className="font-medium text-rose-500">
                  -{formatCurrency(bigLawExpected.totalSanityTax)}
                </span>
                {sanityTaxActive
                  ? `, or ${formatCurrency(bigLawExpected.totalSanityTax / years)}/yr of the Big Law premium.`
                  : '.'}
              </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col xl:col-span-2">
                <h3 className="text-base font-semibold mb-1 text-slate-800">
                  Wealth accumulation vs. pension targets
                </h3>
                <p className="text-xs text-slate-500 mb-6">
                  Dashed lines are the portfolio a Big Law lawyer would need to match each public
                  path&rsquo;s after-tax retirement income. Both targets are drawn; the LSB target
                  used to be computed and then never rendered.
                </p>
                <div className="flex-1 min-h-[380px]">
                  <ResponsiveContainer width="100%" height="100%">
                    {/*
                      ComposedChart plus ReferenceLine, rather than a <Line> nested in an
                      <AreaChart>. The latter is not a supported combination in Recharts,
                      which is why the old target line never painted.
                    */}
                    <ComposedChart
                      data={results.data}
                      margin={{ top: 5, right: 20, bottom: 5, left: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="year"
                        tick={axisTick}
                        tickLine={false}
                        axisLine={false}
                        dy={10}
                      />
                      <YAxis
                        tickFormatter={(val: number) => `$${(val / 1000000).toFixed(1)}M`}
                        tick={axisTick}
                        tickLine={false}
                        axisLine={false}
                        dx={-10}
                      />
                      <Tooltip
                        formatter={(val) => formatCurrency(Number(val ?? 0))}
                        labelFormatter={(label) => `Year ${label}`}
                        contentStyle={chartTooltipStyle}
                      />
                      <Legend wrapperStyle={legendStyle} iconType="circle" />
                      <Area
                        type="monotone"
                        dataKey="partnerPortfolio"
                        name="Big Law (partner)"
                        fill={COLORS.bigLaw}
                        stroke={COLORS.bigLaw}
                        fillOpacity={0.1}
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="noPartnerPortfolio"
                        name="Big Law (never partner)"
                        stroke={COLORS.bigLawAlt}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="crownPortfolio"
                        name="Crown savings"
                        stroke={COLORS.crown}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="legalPortfolio"
                        name="LSB savings"
                        stroke={COLORS.legal}
                        strokeWidth={2}
                        dot={false}
                      />
                      <ReferenceLine
                        y={results.crownTargetPortfolio}
                        stroke={COLORS.crown}
                        strokeDasharray="6 4"
                        strokeWidth={2}
                        label={{
                          value: `Crown target ${formatCurrency(results.crownTargetPortfolio)}`,
                          position: 'insideTopLeft',
                          fill: COLORS.crown,
                          fontSize: 11,
                        }}
                      />
                      <ReferenceLine
                        y={results.legalTargetPortfolio}
                        stroke={COLORS.legal}
                        strokeDasharray="6 4"
                        strokeWidth={2}
                        label={{
                          value: `LSB target ${formatCurrency(results.legalTargetPortfolio)}`,
                          position: 'insideBottomLeft',
                          fill: COLORS.legal,
                          fontSize: 11,
                        }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
                <h3 className="text-base font-semibold mb-6 text-slate-800">
                  Net take-home trajectory
                </h3>
                <div className="flex-1 min-h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={results.data}
                      margin={{ top: 5, right: 20, bottom: 5, left: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="year"
                        tick={axisTick}
                        tickLine={false}
                        axisLine={false}
                        dy={10}
                      />
                      <YAxis
                        tickFormatter={(val: number) => `$${(val / 1000).toFixed(0)}k`}
                        tick={axisTick}
                        tickLine={false}
                        axisLine={false}
                        dx={-10}
                      />
                      <Tooltip
                        content={<NetPayTooltip />}
                        cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '4 4' }}
                      />
                      <Legend wrapperStyle={legendStyle} iconType="circle" />
                      <Line
                        type="monotone"
                        dataKey="partnerNet"
                        name="Big Law (partner)"
                        stroke={COLORS.bigLaw}
                        strokeWidth={2.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="noPartnerNet"
                        name="Big Law (never partner)"
                        stroke={COLORS.bigLawAlt}
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="crownNet"
                        name="Crown Counsel"
                        stroke={COLORS.crown}
                        strokeWidth={2.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="legalNet"
                        name="Legal Counsel (LSB)"
                        stroke={COLORS.legal}
                        strokeWidth={2.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
                <h3 className="text-base font-semibold mb-1 text-slate-800">
                  Cumulative after-tax earnings
                </h3>
                <p className="text-xs text-slate-500 mb-6">Money earned, not money held.</p>
                <div className="flex-1 min-h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={results.data}
                      margin={{ top: 5, right: 20, bottom: 5, left: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="year"
                        tick={axisTick}
                        tickLine={false}
                        axisLine={false}
                        dy={10}
                      />
                      <YAxis
                        tickFormatter={(val: number) => `$${(val / 1000000).toFixed(1)}M`}
                        tick={axisTick}
                        tickLine={false}
                        axisLine={false}
                        dx={-10}
                      />
                      <Tooltip
                        formatter={(val) => formatCurrency(Number(val ?? 0))}
                        labelFormatter={(label) => `Year ${label}`}
                        contentStyle={chartTooltipStyle}
                      />
                      <Legend wrapperStyle={legendStyle} iconType="circle" />
                      <Line
                        type="monotone"
                        dataKey="expectedBlCumulativeNet"
                        name="Big Law (expected)"
                        stroke={COLORS.bigLaw}
                        strokeWidth={2.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="crownCumulativeNet"
                        name="Crown Counsel"
                        stroke={COLORS.crown}
                        strokeWidth={2.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="legalCumulativeNet"
                        name="Legal Counsel (LSB)"
                        stroke={COLORS.legal}
                        strokeWidth={2.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 text-sm text-slate-600 leading-relaxed space-y-3">
              <h3 className="text-base font-semibold text-slate-800">What this model assumes</h3>
              <p>
                <strong>Pension.</strong> PSPP accrues at a flat {(ACCRUAL_RATE * 100).toFixed(2)}%
                of highest average salary per year of service for service earned on or after April
                1, 2022 &mdash; the rate anyone called today will actually accrue at. There is no
                bridge benefit, because the bridge applies only to service earned before April 1,
                2018. Service is capped at {MAX_PENSIONABLE_SERVICE} years, and retiring before the
                plan&rsquo;s unreduced date carries an estimated 5%-per-year reduction.
              </p>
              <p>
                <strong>Savings.</strong> The public sector and Big Law have separate voluntary
                savings rates, because the pension changes savings behaviour and not just savings
                capacity: a PSPP member already has 8.5% of gross going into a defined benefit
                before deciding anything. The two sliders sit on different bases, so each path also
                reports its effective rate as a share of gross with the pension folded in.
                Contributions go to an RRSP first, then a TFSA, then a non-registered account.
                Public-sector members have almost no RRSP room because the pension adjustment
                consumes it, so their savings land in the TFSA and non-registered accounts; Big Law
                fills the RRSP and reinvests the refund. Registered money is taxed on withdrawal,
                which is why the comparison is made on after-tax income rather than raw balances.
              </p>
              <p>
                <strong>Known limits.</strong> No CPP or OAS retirement benefit is credited to any
                path; all three would receive them, so every path is understated similarly. The
                non-registered account ignores accrued capital gains on withdrawal. RRSP room is
                based on current-year rather than prior-year income. The early-retirement reduction
                is an estimate: PSPP publishes eligibility rules but not a single headline factor.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
