from flask import Flask, request, jsonify
import pandas as pd
import numpy as np
from flask_cors import CORS

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

# Load dataset
data = pd.read_csv("afforestation_populated_110plus.csv")

# Constants
CO2_PER_PASSENGER_FLIGHT_TCO2 = 0.25  # ~0.25 tCO₂ per short flight

# Logistic growth function
def logistic_growth(t, B_max, k=0.18, t0=10):
    return B_max / (1 + np.exp(-k * (t - t0)))

# Apply site-specific scaling
def apply_site_modifiers(survival_mean, B_max, precip_factor=1.0, temp_factor=1.0, soil_factor=1.0):
    B_max_adj = B_max * soil_factor * precip_factor
    survival_adj = min(1.0, survival_mean * temp_factor * precip_factor)
    return survival_adj, B_max_adj

# Apply disturbance events
def apply_disturbance(total, p_fire=0.0, fire_impact=0.0, p_drought=0.0, drought_impact=0.0):
    if np.random.rand() < p_fire:
        total *= (1 - fire_impact)
    if np.random.rand() < p_drought:
        total *= (1 - drought_impact)
    return total

# Core simulation
def simulate_species(row, n_trees, years=20, model="linear", n_sim=1000,
                     precip_factor=1.0, temp_factor=1.0, soil_factor=1.0,
                     p_fire=0.0, fire_impact=0.0, p_drought=0.0, drought_impact=0.0):

    B_max = float(row["Biomass_kg_per_tree"])
    co2_20yr = float(row["CO2_20yr_t_per_tree"])
    survival_mean = float(row["Survival_Rate_20yr"])
    survival_sd = 0.05

    survival_mean, B_max = apply_site_modifiers(survival_mean, B_max,
                                                precip_factor, temp_factor, soil_factor)

    results = []
    final_year_samples = []

    for year in range(int(years) + 1):
        sim_outcomes = []
        for _ in range(int(n_sim)):
            survival_rate = np.clip(np.random.normal(survival_mean, survival_sd), 0, 1)

            if model == "linear":
                co2 = (co2_20yr / 20.0) * year
            else:
                biomass = logistic_growth(year, B_max)
                co2 = biomass * 0.47 * (44/12) / 1000.0

            total = co2 * n_trees * survival_rate
            total = apply_disturbance(total, p_fire, fire_impact, p_drought, drought_impact)
            sim_outcomes.append(total)

        results.append({
            "year": year,
            "co2_mean": float(np.mean(sim_outcomes)),
            "co2_low": float(np.percentile(sim_outcomes, 2.5)),
            "co2_high": float(np.percentile(sim_outcomes, 97.5))
        })

        if year == years:
            final_year_samples = sim_outcomes

    return results, final_year_samples

# ----------------- Endpoints -----------------

@app.route("/species", methods=["GET"])
def get_species():
    species_list = sorted(data["Species"].unique().tolist())
    return jsonify(species_list)

@app.route("/simulate", methods=["POST"])
def simulate_endpoint():
    req = request.get_json()
    species = req.get("species")
    n_trees = int(req.get("n_trees", 100))
    years = int(req.get("years", 20))
    model = req.get("model", "linear")
    n_sim = int(req.get("n_sim", 1000))

    row = data[data["Species"].str.lower() == species.lower()]
    if row.empty:
        return jsonify({"error": f"Species '{species}' not found"}), 400
    row = row.iloc[0]

    results, final_samples = simulate_species(row, n_trees, years, model, n_sim)

    # Stakeholder outputs
    stakeholder_traj = {"Corporate": [], "NGO": [], "Government": [], "Public": []}
    for r in results:
        co2 = r["co2_mean"]

        # Corporate
        carbon_credits = co2 * float(row.get("Carbon_Credit_USD_per_tCO2", 0.0))
        roi = carbon_credits - (n_trees * float(row.get("Cost_per_tree_USD", 0.0)))
        stakeholder_traj["Corporate"].append({
            "year": r["year"], "CarbonCredits": carbon_credits, "ROI": roi
        })

        # NGO
        jobs = (n_trees / 1000.0) * float(row.get("Jobs_per_1000_trees", 0.0))
        stakeholder_traj["NGO"].append({
            "year": r["year"], "JobsCreated": jobs, "SurvivalAdjCO2": co2
        })

        # Government
        per_hect = co2 / (n_trees / max(1.0, float(row.get("DBH_cm", 1.0))))
        stakeholder_traj["Government"].append({
            "year": r["year"], "PerHectareCO2": per_hect
        })

        # Public
        cars = co2 * float(row.get("Equiv_Cars_per_tree", 0.0))
        homes = co2 * float(row.get("Equiv_Households_per_tree", 0.0))
        flights = co2 / CO2_PER_PASSENGER_FLIGHT_TCO2
        stakeholder_traj["Public"].append({
            "year": r["year"], "CarsOffRoad": cars,
            "HouseholdsPowered": homes, "FlightsAvoided": flights
        })

    return jsonify({
        "trajectory": results,
        "stakeholders": stakeholder_traj,
        "final_distribution": final_samples
    })

@app.route("/compare", methods=["POST"])
def compare_species():
    req = request.get_json()
    species_list = req.get("species_list", [])
    n_trees = int(req.get("n_trees", 100))
    years = int(req.get("years", 20))
    model = req.get("model", "linear")
    n_sim = int(req.get("n_sim", 500))

    comparison = {}
    for sp in species_list:
        row = data[data["Species"].str.lower() == sp.lower()]
        if row.empty:
            comparison[sp] = {"error": "Species not found"}
            continue
        res, _ = simulate_species(row.iloc[0], n_trees, years, model, n_sim)
        comparison[sp] = res

    return jsonify(comparison)

@app.route("/scenario", methods=["POST"])
def scenario_analysis():
    req = request.get_json()
    species = req.get("species")
    n_trees = int(req.get("n_trees", 100))
    years = int(req.get("years", 20))
    model = req.get("model", "logistic")
    n_sim = int(req.get("n_sim", 1000))

    row = data[data["Species"].str.lower() == species.lower()]
    if row.empty:
        return jsonify({"error": f"Species '{species}' not found"}), 400
    row = row.iloc[0]

    scenarios = req.get("scenarios", {
        "baseline": {},
        "wetter": {"precip_factor": 1.2},
        "hotter": {"temp_factor": 1.15},
        "poor_soil": {"soil_factor": 0.8}
    })

    output = {}
    for name, params in scenarios.items():
        pf = float(params.get("precip_factor", 1.0))
        tf = float(params.get("temp_factor", 1.0))
        sf = float(params.get("soil_factor", 1.0))
        p_fire = float(params.get("p_fire", 0.0))
        fire_impact = float(params.get("fire_impact", 0.0))
        p_drought = float(params.get("p_drought", 0.0))
        drought_impact = float(params.get("drought_impact", 0.0))

        res, _ = simulate_species(row, n_trees, years, model, n_sim,
                               precip_factor=pf, temp_factor=tf, soil_factor=sf,
                               p_fire=p_fire, fire_impact=fire_impact,
                               p_drought=p_drought, drought_impact=drought_impact)
        output[name] = res

    return jsonify(output)

if __name__ == "__main__":
    app.run(debug=True)
