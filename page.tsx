"use client";

import React, { useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";
import { 
  Play, Pause, RotateCcw, AlertTriangle, CheckCircle2, 
  Activity, Clock, Users, Server, Terminal, Moon, Globe
} from "lucide-react";

// Types
interface Workflow {
  id: string;
  name: string;
  status: "Running" | "Paused" | "Failed";
  type: string;
  last_run: string;
  success_rate: number;
}

interface Metrics {
  active_sessions: number;
  success_rate: number;
  avg_latency: number;
  errors: number;
}

interface LogMessage {
  message: string;
}

export default function Dashboard() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    active_sessions: 0,
    success_rate: 0,
    avg_latency: 0,
    errors: 0
  });
  const [logs, setLogs] = useState<string[]>([]);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll logs
  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs]);

  // Connection
  useEffect(() => {
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    
    // Fetch initial REST data
    fetch(`${backendUrl}/api/workflows`)
      .then(res => res.json())
      .then(data => setWorkflows(data))
      .catch(err => console.error("Error fetching workflows:", err));

    fetch(`${backendUrl}/api/metrics`)
      .then(res => res.json())
      .then(data => setMetrics(data))
      .catch(err => console.error("Error fetching metrics:", err));

    // Connect WebSocket
    const newSocket = io(backendUrl);
    setSocket(newSocket);

    newSocket.on("connect", () => {
      setLogs(prev => [...prev, `[System] Connected to WebSocket at ${backendUrl}`]);
    });

    newSocket.on("metrics_update", (newMetrics: Metrics) => {
      setMetrics(newMetrics);
    });

    newSocket.on("workflow_update", (updatedWf: Workflow) => {
      setWorkflows(prevWorkflows => {
        const index = prevWorkflows.findIndex(w => w.id === updatedWf.id);
        if (index !== -1) {
          const newWfs = [...prevWorkflows];
          newWfs[index] = updatedWf;
          return newWfs;
        }
        return [...prevWorkflows, updatedWf];
      });
    });

    newSocket.on("new_log", (log: LogMessage) => {
      setLogs(prev => [...prev.slice(-99), log.message]); // Keep last 100 logs
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const handleAction = async (id: string, action: "pause" | "resume" | "retry") => {
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    try {
      await fetch(`${backendUrl}/api/workflows/${id}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action })
      });
    } catch (err) {
      console.error(`Failed to execute ${action} on ${id}`, err);
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case "Running": return "bg-green-500/10 text-green-500 border-green-500/20";
      case "Paused": return "bg-amber-500/10 text-amber-500 border-amber-500/20";
      case "Failed": return "bg-red-500/10 text-red-500 border-red-500/20";
      default: return "bg-slate-500/10 text-slate-500 border-slate-500/20";
    }
  };

  const getStatusIcon = (status: string) => {
    switch(status) {
      case "Running": return <CheckCircle2 className="w-4 h-4 mr-1.5" />;
      case "Paused": return <Pause className="w-4 h-4 mr-1.5" />;
      case "Failed": return <AlertTriangle className="w-4 h-4 mr-1.5" />;
      default: return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-slate-200 font-sans selection:bg-blue-500/30">
      {/* Global Header */}
      <header className="sticky top-0 z-50 flex items-center justify-between px-6 py-4 bg-[#0a0a0c]/80 backdrop-blur-md border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-600 rounded-lg shadow-lg shadow-blue-500/20">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">EduAI Monitor</h1>
        </div>
        <div className="flex items-center gap-4">
          <button className="p-2 text-slate-400 hover:text-white transition-colors rounded-md hover:bg-white/5">
            <Globe className="w-5 h-5" />
          </button>
          <button className="p-2 text-slate-400 hover:text-white transition-colors rounded-md hover:bg-white/5">
            <Moon className="w-5 h-5" />
          </button>
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-500 ring-2 ring-white/10"></div>
        </div>
      </header>

      <main className="p-6 max-w-7xl mx-auto space-y-6">
        
        {/* KPI Overview Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard 
            title="Active Sessions" 
            value={metrics.active_sessions.toString()} 
            icon={<Users className="w-5 h-5 text-blue-400" />} 
          />
          <MetricCard 
            title="Avg Success Rate" 
            value={`${metrics.success_rate.toFixed(1)}%`} 
            icon={<CheckCircle2 className="w-5 h-5 text-green-400" />} 
          />
          <MetricCard 
            title="Avg Latency" 
            value={`${metrics.avg_latency.toFixed(2)}s`} 
            icon={<Clock className="w-5 h-5 text-amber-400" />} 
          />
          <MetricCard 
            title="Open Errors" 
            value={metrics.errors.toString()} 
            icon={<AlertTriangle className="w-5 h-5 text-red-400" />} 
            alert={metrics.errors > 0}
          />
        </div>

        {/* Workflows Table */}
        <section className="bg-white/[0.02] border border-white/10 rounded-xl overflow-hidden shadow-2xl">
          <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Server className="w-5 h-5 text-indigo-400" /> API Workflows
            </h2>
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
              {workflows.length} Active
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-400 bg-white/[0.02] border-b border-white/5">
                  <th className="px-6 py-4 font-medium">Workflow</th>
                  <th className="px-6 py-4 font-medium">Type</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium text-right">Success Rate</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {workflows.map((wf) => (
                  <tr key={wf.id} className="hover:bg-white/[0.02] transition-colors group">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-200">{wf.name}</div>
                      <div className="text-xs text-slate-500 mt-1 font-mono">{wf.id}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-white/5 text-slate-300 border border-white/10">
                        {wf.type}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(wf.status)}`}>
                        {getStatusIcon(wf.status)}
                        {wf.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-sm font-medium text-slate-300">{wf.success_rate.toFixed(1)}%</span>
                        <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all duration-500 ${wf.success_rate < 90 ? 'bg-red-500' : 'bg-green-500'}`} 
                            style={{ width: `${wf.success_rate}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        {wf.status === "Running" && (
                          <ActionButton icon={<Pause className="w-4 h-4" />} label="Pause" onClick={() => handleAction(wf.id, "pause")} />
                        )}
                        {wf.status === "Paused" && (
                          <ActionButton icon={<Play className="w-4 h-4" />} label="Resume" onClick={() => handleAction(wf.id, "resume")} />
                        )}
                        {wf.status === "Failed" && (
                          <ActionButton icon={<RotateCcw className="w-4 h-4" />} label="Retry" onClick={() => handleAction(wf.id, "retry")} danger />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {workflows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                      Loading workflows...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live Log Terminal */}
        <section className="bg-black/90 border border-white/10 rounded-xl overflow-hidden shadow-2xl flex flex-col h-72">
          <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2 bg-[#1a1b1e]">
            <Terminal className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-medium text-slate-300 tracking-wide uppercase">System Logs</span>
            <div className="ml-auto flex gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500/50"></div>
              <div className="w-2.5 h-2.5 rounded-full bg-amber-500/50"></div>
              <div className="w-2.5 h-2.5 rounded-full bg-green-500/50"></div>
            </div>
          </div>
          <div className="p-4 font-mono text-sm overflow-y-auto flex-1 custom-scrollbar">
            <div className="space-y-1.5">
              {logs.length === 0 ? (
                <div className="text-slate-600">Waiting for logs...</div>
              ) : (
                logs.map((log, i) => (
                  <div key={i} className={`flex ${log.includes('[ERROR]') || log.includes('[CRITICAL]') ? 'text-red-400' : log.includes('[WARN]') ? 'text-amber-400' : 'text-slate-400'}`}>
                    <span className="text-slate-600 select-none mr-3">{String(i + 1).padStart(4, '0')}</span>
                    <span className="break-all">{log}</span>
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}

function MetricCard({ title, value, icon, alert = false }: { title: string, value: string, icon: React.ReactNode, alert?: boolean }) {
  return (
    <div className={`p-5 rounded-xl border bg-white/[0.02] shadow-lg relative overflow-hidden transition-colors duration-500 ${alert ? 'border-red-500/30 bg-red-500/5' : 'border-white/10'}`}>
      {alert && <div className="absolute top-0 left-0 w-full h-1 bg-red-500 animate-pulse" />}
      <div className="flex justify-between items-start">
        <h3 className="text-sm font-medium text-slate-400">{title}</h3>
        <div className="p-2 bg-white/5 rounded-lg border border-white/5">
          {icon}
        </div>
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-3xl font-bold text-white tracking-tight">{value}</span>
      </div>
    </div>
  );
}

function ActionButton({ icon, label, onClick, danger = false }: { icon: React.ReactNode, label: string, onClick: () => void, danger?: boolean }) {
  return (
    <button 
      onClick={onClick}
      className={`p-1.5 rounded-md border transition-all ${
        danger 
          ? 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20 hover:border-red-500/40 hover:text-red-400' 
          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10 hover:border-white/30 hover:text-white'
      }`}
      title={label}
    >
      {icon}
    </button>
  );
}
