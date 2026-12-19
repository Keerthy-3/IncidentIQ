import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Brain, Cpu, Database, RefreshCw, Settings } from "lucide-react";
import { api } from "@/services/api";

export function SettingsPage() {
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: api.getSettings,
  });

  const [llmTest, setLlmTest] = useState<Record<string, any> | null>(null);
  const [memTest, setMemTest] = useState<Record<string, any> | null>(null);
  const [testingLlm, setTestingLlm] = useState(false);
  const [testingMem, setTestingMem] = useState(false);

  const testLlm = async () => {
    setTestingLlm(true);
    try {
      setLlmTest(await api.getLlmHealth());
    } finally {
      setTestingLlm(false);
    }
  };

  const testMem = async () => {
    setTestingMem(true);
    try {
      setMemTest(await api.getMemoryHealth());
    } finally {
      setTestingMem(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <Settings className="h-5 w-5 text-slate-300" /> System &amp; Integration Settings
        </h2>
        <p className="text-xs text-slate-400">
          Credentials are loaded securely from backend <code className="text-indigo-300">.env</code> and never exposed to the browser.
        </p>
      </div>

      {/* Groq LLM Settings */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-400" /> Groq LLM Configuration
          </h3>
          <button
            onClick={testLlm}
            disabled={testingLlm}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${testingLlm ? "animate-spin" : ""}`} />
            Test Groq Connection
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-300">
          <div>Primary Model: <span className="font-mono text-indigo-300">{settings?.ai?.model}</span></div>
          <div>Fallback Model: <span className="font-mono text-indigo-300">{settings?.ai?.fallback_model}</span></div>
          <div>API Key: <span className="font-mono">{settings?.ai?.api_key_masked}</span></div>
          <div>Configured: <span className={settings?.ai?.configured ? "text-emerald-400" : "text-amber-400"}>{String(settings?.ai?.configured)}</span></div>
        </div>
        {llmTest && (
          <div className={`rounded-lg border p-3 ${llmTest.connected ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-red-500/40 bg-red-500/10 text-red-200"}`}>
            {llmTest.connected ? `Connected to Groq (${llmTest.model})` : llmTest.error}
          </div>
        )}
      </div>

      {/* Hindsight Memory Settings */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Brain className="h-4 w-4 text-purple-400" /> Hindsight Persistent Memory
          </h3>
          <button
            onClick={testMem}
            disabled={testingMem}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${testingMem ? "animate-spin" : ""}`} />
            Test Hindsight Connection
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-300">
          <div>Endpoint: <span className="font-mono text-indigo-300">{settings?.hindsight?.base_url}</span></div>
          <div>Bank ID: <span className="font-mono text-indigo-300">{settings?.hindsight?.bank_id}</span></div>
          <div>API Key: <span className="font-mono">{settings?.hindsight?.api_key_masked}</span></div>
          <div>Configured: <span className={settings?.hindsight?.configured ? "text-emerald-400" : "text-amber-400"}>{String(settings?.hindsight?.configured)}</span></div>
        </div>
        {memTest && (
          <div className={`rounded-lg border p-3 ${memTest.connected ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-red-500/40 bg-red-500/10 text-red-200"}`}>
            {memTest.connected ? `Connected to Hindsight (${memTest.version})` : memTest.error}
          </div>
        )}
      </div>

      {/* Database */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-2 text-xs">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Database className="h-4 w-4 text-emerald-400" /> Application Database
        </h3>
        <div className="text-slate-300">
          Engine: <strong>{settings?.database?.engine}</strong> • Status:{" "}
          <span className={settings?.database?.connected ? "text-emerald-400" : "text-red-400"}>
            {settings?.database?.connected ? "Connected" : "Disconnected"}
          </span>
        </div>
      </div>

      {/* Setup Instructions */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-2 text-xs">
        <h3 className="text-sm font-semibold text-white">Configuring Credentials in .env</h3>
        <pre className="rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-slate-300 overflow-x-auto">
{`GROQ_API_KEY=gsk_your_groq_key
GROQ_MODEL=openai/gpt-oss-120b
GROQ_FALLBACK_MODEL=qwen/qwen3-32b

HINDSIGHT_BASE_URL=https://api.hindsight.vectorize.io
HINDSIGHT_API_KEY=your_hindsight_api_key
HINDSIGHT_BANK_ID=incidentiq-production-memory`}
        </pre>
      </div>
    </div>
  );
}
