import React, { useState, useEffect } from "react";
import {
  LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend, Area, ResponsiveContainer,
  BarChart, Bar
} from "recharts";
import { AlertTriangle } from "lucide-react";

function App() {
  const [speciesList, setSpeciesList] = useState([]);
  const [species, setSpecies] = useState("");
  const [selectedSpecies, setSelectedSpecies] = useState([]);
  const [nTrees, setNTrees] = useState(100);
  const [years, setYears] = useState(20);
  const [model, setModel] = useState("linear");

  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  const [activeView, setActiveView] = useState("CO2");
  const [activeStakeholder, setActiveStakeholder] = useState("Corporate");

  const [compareResults, setCompareResults] = useState(null);

  useEffect(() => {
    fetch("http://127.0.0.1:5000/species")
      .then(r => r.json())
      .then(d => {
        setSpeciesList(d);
        if (d.length > 0) setSpecies(d[0]);
      })
      .catch(err => console.error(err));
  }, []);

  const runSimulation = async () => {
    setError(null);
    try {
      const res = await fetch("http://127.0.0.1:5000/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ species, n_trees: nTrees, years, model })
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Simulation failed");
      } else {
        setResults(data);
        setCompareResults(null);
      }
    } catch (err) {
      setError("⚠ Failed to connect to backend.");
    }
  };

  const runComparison = async (spList) => {
    if (!spList || spList.length < 2) {
      setError("⚠ Please select at least 2 species for comparison.");
      return;
    }
    try {
      const res = await fetch("http://127.0.0.1:5000/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ species_list: spList, n_trees: nTrees, years, model })
      });
      const data = await res.json();
      setCompareResults(data);
      setResults(null);
      setError(null);
    } catch (err) {
      setError("⚠ Comparison failed");
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex">
      {/* Sidebar */}
      <div className="w-64 bg-gray-800 p-6 flex flex-col space-y-6 shadow-xl">
        <h1 className="text-2xl font-bold text-green-400">🌱 Afforest Dash</h1>
        <nav className="flex flex-col space-y-4 text-gray-400">
          <button onClick={() => setActiveView("CO2")} className="hover:text-white">CO₂ Sequestration</button>
          <button onClick={() => setActiveView("Stakeholders")} className="hover:text-white">Stakeholders</button>
          <button onClick={() => setActiveView("Comparison")} className="hover:text-white">Comparison</button>
          <button onClick={() => setActiveView("CostBenefit")} className="hover:text-white">Cost–Benefit</button>
          <button onClick={() => setActiveView("Uncertainty")} className="hover:text-white">Uncertainty</button>
        </nav>
      </div>

      {/* Main */}
      <div className="flex-1 p-8 flex gap-8">
        {/* Input Form */}
        <div className="w-80 bg-gray-800 rounded-2xl p-6 border border-gray-700">
          <h2 className="text-xl font-bold mb-4 text-green-400">Simulation Input</h2>

          <label className="block mb-1 text-sm">Species</label>
          <select value={species} onChange={(e)=>setSpecies(e.target.value)}
                  className="w-full p-2 mb-3 rounded bg-gray-700 border border-gray-600">
            {speciesList.map((s,i)=> <option key={i} value={s}>{s}</option>)}
          </select>

          <InputField label="Number of Trees" type="number" value={nTrees} onChange={e=>setNTrees(e.target.value)} />
          <InputField label="Years" type="number" value={years} onChange={e=>setYears(e.target.value)} />

          <label className="block text-sm mb-1">Model</label>
          <select value={model} onChange={(e)=>setModel(e.target.value)}
                  className="w-full p-2 mb-3 rounded bg-gray-700 border border-gray-600">
            <option value="linear">Linear</option>
            <option value="logistic">Logistic</option>
          </select>

          <button onClick={runSimulation}
                  className="w-full bg-green-500 text-white py-2 rounded-lg font-bold hover:bg-green-600 transition">
            Run Simulation
          </button>

          {error && activeView !== "Comparison" && (
            <div className="mt-4 bg-red-600 bg-opacity-20 border border-red-600 text-red-400 p-3 rounded-lg flex items-center space-x-2">
              <AlertTriangle size={18} />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Chart Area */}
        <div className="flex-1">
          {/* CO2 Sequestration */}
          {activeView === "CO2" && results && (
            <ChartCard title="CO₂ Sequestration" data={results.trajectory}
                       lines={[{ key:"co2_mean", color:"#10B981", name:"Mean CO₂" }]}
                       areas={[{ high:"co2_high", low:"co2_low", color:"#10B981" }]} />
          )}

          {/* Stakeholders */}
          {activeView === "Stakeholders" && results && (
            <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700">
              <h2 className="text-xl font-bold mb-4 text-green-400">Stakeholder Dashboard</h2>
              <select value={activeStakeholder} onChange={(e)=>setActiveStakeholder(e.target.value)}
                      className="mb-4 p-2 bg-gray-700 rounded">
                {Object.keys(results.stakeholders).map((s,i)=> <option key={i}>{s}</option>)}
              </select>
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={results.stakeholders[activeStakeholder]}>
                  <CartesianGrid stroke="#444" />
                  <XAxis dataKey="year" stroke="#AAA" />
                  <YAxis stroke="#AAA" />
                  <Tooltip />
                  <Legend />
                  {Object.keys(results.stakeholders[activeStakeholder][0] || {})
                    .filter(k => k !== "year")
                    .map((k,i)=> (
                      <Line key={i} type="monotone" dataKey={k} stroke="#10B981" />
                    ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Cost–Benefit */}
          {activeView === "CostBenefit" && results && (
            <ChartCard title="Cost–Benefit (Corporate)" data={results.stakeholders.Corporate}
                       lines={[
                         { key:"ROI", color:"#10B981", name:"ROI" },
                         { key:"CarbonCredits", color:"#3B82F6", name:"Carbon Credits" }
                       ]} />
          )}

          {/* Uncertainty Histogram */}
          {activeView === "Uncertainty" && results && results.final_distribution && (
            <ChartCardHistogram title="Final-Year CO₂ Distribution" data={results.final_distribution} />
          )}

          {/* Comparison */}
          {activeView === "Comparison" && (
            <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700">
              <h2 className="text-xl font-bold mb-4 text-green-400">Species Comparison</h2>

              <p className="text-sm mb-2 text-gray-400">Select at least 2 species:</p>
              <div className="max-h-48 overflow-y-auto mb-4 border border-gray-700 rounded p-2 bg-gray-900">
                {speciesList.map((s, i) => (
                  <label key={i} className="flex items-center space-x-2 text-sm mb-1">
                    <input
                      type="checkbox"
                      value={s}
                      checked={selectedSpecies.includes(s)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedSpecies([...selectedSpecies, s]);
                        } else {
                          setSelectedSpecies(selectedSpecies.filter(sp => sp !== s));
                        }
                      }}
                      className="accent-green-500"
                    />
                    <span>{s}</span>
                  </label>
                ))}
              </div>

              <button
                onClick={() => runComparison(selectedSpecies)}
                className="w-full bg-blue-500 text-white py-2 rounded-lg font-bold hover:bg-blue-600 transition mb-6"
              >
                Run Comparison
              </button>

              {error && (
                <div className="mb-4 bg-red-600 bg-opacity-20 border border-red-600 text-red-400 p-3 rounded-lg flex items-center space-x-2">
                  <AlertTriangle size={18} />
                  <span>{error}</span>
                </div>
              )}

              {compareResults && (
                <>
                  <ChartCard title="Comparison Results" multiData={compareResults}
                             multi={true} colorList={["#10B981","#3B82F6","#F59E0B","#8B5CF6","#F472B6","#FACC15"]} />
                  <ComparisonTable data={compareResults} years={years} />
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* Helpers */
function InputField({ label, ...props }) {
  return (
    <div className="mb-3">
      <label className="block text-sm mb-1">{label}</label>
      <input {...props}
             className="w-full p-2 rounded bg-gray-700 border border-gray-600 focus:ring-2 focus:ring-green-400 outline-none"/>
    </div>
  );
}

function ChartCard({ title, data, lines=[], areas=[], multiData=null, multi=false, colorList=[] }) {
  return (
    <div className="bg-gray-800 rounded-2xl shadow-lg p-6 border border-gray-700">
      <h2 className="text-2xl font-bold text-green-400 mb-4">{title}</h2>
      <ResponsiveContainer width="100%" height={400}>
        <LineChart data={multi ? undefined : data}>
          <CartesianGrid stroke="#444" />
          <XAxis dataKey="year" stroke="#AAA" />
          <YAxis stroke="#AAA" />
          <Tooltip />
          <Legend />
          {multi && multiData &&
            Object.entries(multiData).map(([name, arr],i)=> (
              <Line key={i} data={arr} dataKey="co2_mean" name={name} stroke={colorList[i%colorList.length]} />
            ))
          }
          {!multi && areas.map((a,i)=> (
            <Area key={i}
                  type="monotone"
                  dataKey={a.high}
                  stroke="none"
                  fill={a.color}
                  fillOpacity={0.15}
                  baseLine={d => d[a.low]} />
          ))}
          {!multi && lines.map((l,i)=> (
            <Line key={i} type="monotone" dataKey={l.key} stroke={l.color} name={l.name} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartCardHistogram({ title, data }) {
  const binCount = 20;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const step = (max - min) / binCount;

  const bins = Array.from({ length: binCount }, (_, i) => ({
    bin: `${(min + i*step).toFixed(1)}–${(min + (i+1)*step).toFixed(1)}`,
    count: data.filter(v => v >= (min + i*step) && v < (min + (i+1)*step)).length
  }));

  return (
    <div className="bg-gray-800 rounded-2xl shadow-lg p-6 border border-gray-700">
      <h2 className="text-2xl font-bold text-green-400 mb-4">{title}</h2>
      <ResponsiveContainer width="100%" height={400}>
        <BarChart data={bins}>
          <CartesianGrid stroke="#444" />
          <XAxis dataKey="bin" stroke="#AAA" angle={-45} textAnchor="end" interval={0} />
          <YAxis stroke="#AAA" />
          <Tooltip />
          <Bar dataKey="count" fill="#10B981" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ComparisonTable({ data, years }) {
  const speciesNames = Object.keys(data);
  const lastYear = years;

  const values = speciesNames.map(sp => data[sp][data[sp].length - 1].co2_mean);
  const maxVal = Math.max(...values);
  const minVal = Math.min(...values);

  return (
    <div className="bg-gray-800 rounded-2xl shadow-lg p-6 border border-gray-700 mt-6">
      <h2 className="text-2xl font-bold text-green-400 mb-4">
        Comparison Summary (Year {lastYear})
      </h2>
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-gray-600">
            <th className="p-2">Species</th>
            <th className="p-2">Mean CO₂ (t)</th>
            <th className="p-2">Low (t)</th>
            <th className="p-2">High (t)</th>
          </tr>
        </thead>
        <tbody>
          {speciesNames.map((sp, i) => {
            const traj = data[sp];
            if (!Array.isArray(traj) || traj.length === 0) return null;
            const final = traj[traj.length - 1];
            const meanVal = final.co2_mean;
            let rowColor = "";
            if (meanVal === maxVal) rowColor = "text-green-400 font-bold";
            if (meanVal === minVal) rowColor = "text-red-400 font-bold";
            return (
              <tr key={i} className="border-b border-gray-700">
                <td className={`p-2 ${rowColor}`}>{sp}</td>
                <td className={`p-2 ${rowColor}`}>{final.co2_mean.toFixed(2)}</td>
                <td className="p-2">{final.co2_low.toFixed(2)}</td>
                <td className="p-2">{final.co2_high.toFixed(2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default App;
