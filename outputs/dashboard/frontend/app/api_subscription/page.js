// app/api_subscription/page.js
'use client';

import { useState } from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import CatAssistantBubble from '@/components/CatAssistantBubble';

const PLANS = [
  { name: 'Starter', price: '₹0/mo', quota: '1,000 TSP calls/day', desc: 'Heuristic selector + basic matrix.' },
  { name: 'Pro Route', price: '₹1,499/mo', quota: '50,000 TSP calls/day', desc: 'Google Maps weights + API keys.' },
  { name: 'Fleet Scale', price: 'Custom', quota: 'Unlimited + SLA', desc: 'Dedicated FastAPI workers.' },
];

export default function ApiSubscriptionPage() {
  const [selected, setSelected] = useState('Pro Route');
  const [apiKey, setApiKey] = useState('opti_live_98a7f6c5d4e3');

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-12 space-y-8">
        <div>
          <h1 className="text-3xl font-extrabold">OptiRoute API Subscription</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate keys for `/api/model-solve` and `/api/solve-all`.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`bg-white p-6 rounded-2xl border ${
                selected === plan.name ? 'border-blue-600 ring-2 ring-blue-100' : 'border-slate-200'
              }`}
            >
              <h2 className="font-bold text-lg">{plan.name}</h2>
              <p className="text-2xl font-black text-blue-600 mt-2">{plan.price}</p>
              <p className="text-xs font-semibold text-slate-500 mt-1">{plan.quota}</p>
              <p className="text-sm text-slate-600 mt-3">{plan.desc}</p>
              <button
                type="button"
                onClick={() => {
                  setSelected(plan.name);
                  setApiKey(`opti_${plan.name.toLowerCase().replace(/\s+/g, '_')}_${Date.now().toString(36)}`);
                }}
                className="mt-5 w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {selected === plan.name ? 'Active Plan' : 'Select Plan'}
              </button>
            </div>
          ))}
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500 font-semibold">Active API Key ({selected})</p>
            <code className="text-sm font-mono text-slate-900">{apiKey}</code>
          </div>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(apiKey)}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
          >
            Copy Key
          </button>
        </div>
      </main>
      <Footer />
      <CatAssistantBubble />
    </div>
  );
}
