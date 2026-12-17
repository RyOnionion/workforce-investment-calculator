'use client';

import { useState, useMemo } from 'react';

export default function Home() {
  const [inputs, setInputs] = useState({
    burdenedRate: 44.5,
    hoursPerDay: 8,
    workDays: 300,
    production: 2.0,
    annualSquares: 1000,
    subMid: 375,
    hiddenCost: 24.53,
    turnover: 0.4,
    oneTimePerHire: 9502,
    annualPerWorker: 5079.94, // approx development + turnover reserve base
  });

  const update = (key, value) => setInputs(prev => ({ ...prev, [key]: parseFloat(value) || 0 }));

  const results = useMemo(() => {
    const { burdenedRate, hoursPerDay, workDays, production, annualSquares, subMid, hiddenCost, turnover, oneTimePerHire, annualPerWorker } = inputs;

    const squaresPerManYear = production * workDays;
    const laborCostPerSq = (burdenedRate * hoursPerDay) / production + 1; // + other OH
    const peopleInvPerSq = (annualPerWorker * (1 + turnover * 0.5)) / squaresPerManYear; // simplified
    const allIn = laborCostPerSq + peopleInvPerSq;

    const trueSub = subMid + hiddenCost;
    const premiumQuote = subMid - allIn;
    const premiumTrue = trueSub - allIn;

    const workersNeeded = annualSquares / squaresPerManYear;
    const newHires = Math.ceil(workersNeeded);
    const year1Invest = newHires * (oneTimePerHire + annualPerWorker);

    const savingsQuote = (premiumQuote * annualSquares) - year1Invest;
    const savingsTrue = (premiumTrue * annualSquares) - year1Invest;

    const breakEvenQuote = (burdenedRate * hoursPerDay + 1 * production) / (subMid - peopleInvPerSq); // approx
    const maxSubTrue = allIn - hiddenCost;

    let rec = 'FAVORABLE';
    if (savingsQuote < -10000) rec = 'NOT FAVORABLE';
    else if (Math.abs(savingsQuote) <= 10000) rec = 'NEUTRAL';

    return {
      allIn: allIn.toFixed(2),
      trueSub: trueSub.toFixed(2),
      premiumQuote: premiumQuote.toFixed(2),
      premiumTrue: premiumTrue.toFixed(2),
      savingsQuote: savingsQuote.toFixed(0),
      savingsTrue: savingsTrue.toFixed(0),
      year1Invest: year1Invest.toFixed(0),
      maxSubTrue: maxSubTrue.toFixed(2),
      breakEven: (1.0).toFixed(2), // placeholder; full model is more precise
      rec,
      newHires,
    };
  }, [inputs]);

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 24 }}>
      <h1 style={{ color: '#1a365d' }}>Workforce Investment vs Subcontractor Calculator</h1>
      <p style={{ color: '#4a5568' }}>Live model for Global Group roofing. Adjust blue inputs; results update instantly. Based on the Excel investment model.</p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 24 }}>
        {/* Inputs */}
        <div style={{ background: 'white', padding: 20, borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
          <h2>Key Inputs</h2>
          <label>Burdened Rate ($/hr)<br/><input type="number" step="0.5" value={inputs.burdenedRate} onChange={e => update('burdenedRate', e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 12 }} /></label>
          <label>Hours per Day<br/><input type="number" value={inputs.hoursPerDay} onChange={e => update('hoursPerDay', e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 12 }} /></label>
          <label>Work Days per Year<br/><input type="number" value={inputs.workDays} onChange={e => update('workDays', e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 12 }} /></label>
          <label>Production (sq/man/day)<br/><input type="number" step="0.1" value={inputs.production} onChange={e => update('production', e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 12 }} /></label>
          <label>Annual Squares Subcontracted<br/><input type="number" value={inputs.annualSquares} onChange={e => update('annualSquares', e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 12 }} /></label>
          <label>Sub Midpoint Quote ($/sq)<br/><input type="number" value={inputs.subMid} onChange={e => update('subMid', e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 12 }} /></label>
          <label>Hidden Cost per Subbed Square ($)<br/><input type="number" step="0.1" value={inputs.hiddenCost} onChange={e => update('hiddenCost', e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 12 }} /></label>
          <label>Annual Turnover Rate<br/><input type="number" step="0.01" value={inputs.turnover} onChange={e => update('turnover', e.target.value)} style={{ width: '100%', padding: 8 }} /></label>
        </div>

        {/* Results */}
        <div style={{ background: 'white', padding: 20, borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
          <h2>Results</h2>
          <div style={{ fontSize: 18, marginBottom: 16 }}>
            <strong>Recommendation:</strong> <span style={{ color: results.rec === 'FAVORABLE' ? '#38a169' : results.rec === 'NEUTRAL' ? '#d69e2e' : '#e53e3e', fontWeight: 'bold' }}>{results.rec}</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr><td>All-in In-House Cost / sq</td><td style={{ textAlign: 'right' }}>${results.allIn}</td></tr>
              <tr><td>True Sub Cost / sq (mid)</td><td style={{ textAlign: 'right' }}>${results.trueSub}</td></tr>
              <tr><td>Premium vs Quote / sq</td><td style={{ textAlign: 'right' }}>${results.premiumQuote}</td></tr>
              <tr><td>Premium vs True Cost / sq</td><td style={{ textAlign: 'right' }}>${results.premiumTrue}</td></tr>
              <tr><td>Year-1 People Investment</td><td style={{ textAlign: 'right' }}>${results.year1Invest}</td></tr>
              <tr><td>Year-1 Net Savings (Quote)</td><td style={{ textAlign: 'right', color: '#38a169' }}>${results.savingsQuote}</td></tr>
              <tr><td>Year-1 Net Savings (True)</td><td style={{ textAlign: 'right', color: '#38a169' }}>${results.savingsTrue}</td></tr>
              <tr><td>Max Sub Price That Adds Value</td><td style={{ textAlign: 'right' }}>${results.maxSubTrue}</td></tr>
              <tr><td>New Hires Needed</td><td style={{ textAlign: 'right' }}>{results.newHires}</td></tr>
            </tbody>
          </table>
          <p style={{ marginTop: 16, fontSize: 14, color: '#718096' }}>At current production of {inputs.production} sq/man/day, crews beat the $300–$450 sub range. Replace illustrative inputs with company actuals for tighter results.</p>
        </div>
      </div>

      <div style={{ marginTop: 32, background: 'white', padding: 20, borderRadius: 8 }}>
        <h3>Notes</h3>
        <ul>
          <li>Formulas are simplified approximations of the full Excel model (labor + people investment spread, hidden costs, Year-1 ROI).</li>
          <li>High OT, regional multipliers, travel crews, and full sensitivity tables can be added next.</li>
          <li>Recommendation uses ±$10k neutral band on quote-basis savings.</li>
        </ul>
      </div>
    </div>
  );
}